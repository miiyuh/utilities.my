import { Flag } from '@/components/flag';
import React from 'react';
import { addDays, addHours, differenceInCalendarDays, format, isSameDay, startOfDay } from 'date-fns';
import { Sidebar, SidebarInset } from '@/components/ui/sidebar';
import { SidebarContent } from '@/components/sidebar-content';
import { PageHeader } from '@/components/page-header';
import { PageIntro } from '@/components/page-intro';
import { ToolMethodology } from '@/components/tool-methodology';
import { Button, buttonVariants } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { Combobox } from '@/components/ui/combobox';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { useToolSettings } from '@/hooks/use-tool-settings';
import { ALL_ZONES, findCityZone, zoneLabel } from '@/lib/timezones';
import { Globe, X, ArrowLeft, ArrowRight, ArrowClockwise, CaretUp, CaretDown, Calendar as CalendarIcon, CalendarPlus, DownloadSimple } from '@phosphor-icons/react';
import { Input } from '@/components/ui/input';
import { buildIcs, googleCalendarUrl, outlookUrl, type CalendarEvent } from '@/lib/calendar-links';
import { downloadBlob, isIOSOrSafari } from '@/lib/image-utils';
import { Hint } from '@/components/ui/tooltip';
import { gmtOffset, inZone, localTimeZone } from '@/lib/zoned';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const STORAGE_KEY = 'utilities.timezone-converter.zones';
/** Width of the zone-label column in px - must match the `w-48` class on labels. */
const LABEL_W = 192;

interface HourRange {
  start: number;
  end: number;
}

/** Compact 12-hour label used on the hour ruler. */
function hourRuler12(h: number): string {
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return h < 12 ? `${h}a` : `${h - 12}p`;
}

/** Tailwind classes describing day / evening / night for a local hour. */
function cellTone(hour: number, isNow: boolean, isSelected: boolean): string {
  let base: string;
  if (hour >= 9 && hour < 18) base = 'bg-primary/15 text-foreground'; // working hours
  else if (hour >= 7 && hour < 21) base = 'bg-muted text-foreground'; // daytime
  else base = 'bg-background text-muted-foreground/70'; // night
  // Selection and "now" are drawn as an outline overlay on top of the grid
  // (see the range/now overlay boxes below), not a per-cell fill, so only
  // text emphasis is added here.
  if (isSelected) base += ' text-foreground font-medium';
  else if (isNow) base += ' text-foreground font-semibold';
  return base;
}

export default function TimezoneConverterPage() {
  const fieldId = React.useId();
  const localZone = React.useMemo(() => localTimeZone(), []);

  const [zones, setZones] = React.useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch {
      /* ignore */
    }
    return [localZone, 'America/New_York', 'Europe/London', 'Asia/Tokyo'];
  });

  const [dayOffset, setDayOffset] = React.useState(0);
  const [range, setRange] = React.useState<HourRange | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const { fns: dj, is24h } = useToolSettings();
  const [use24h, setUse24h] = React.useState(is24h);
  const dragAnchor = React.useRef<number | null>(null);
  const gridRef = React.useRef<HTMLDivElement | null>(null);
  const [now, setNow] = React.useState(() => new Date());

  React.useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Map a pointer X coordinate to an hour-column index (0–23) inside the grid.
  const columnFromClientX = React.useCallback((clientX: number): number => {
    const el = gridRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cellW = (rect.width - LABEL_W) / HOURS.length;
    const raw = Math.floor((clientX - rect.left - LABEL_W) / cellW);
    return Math.min(HOURS.length - 1, Math.max(0, raw));
  }, []);

  const startDrag = (index: number) => {
    dragAnchor.current = index;
    setRange({ start: index, end: index });
    setDragging(true);
  };

  // While dragging, track the pointer across the whole window so fast drags
  // (and touch drags) never lose the selection between cells.
  React.useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent) => {
      const anchor = dragAnchor.current;
      if (anchor == null) return;
      const idx = columnFromClientX(e.clientX);
      const start = Math.min(anchor, idx);
      const end = Math.max(anchor, idx);
      // Most moves stay in the same hour; keeping the old range then skips a redraw of every cell.
      setRange((prev) => (prev?.start === start && prev.end === end ? prev : { start, end }));
    };
    const onUp = () => {
      setDragging(false);
      dragAnchor.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [dragging, columnFromClientX]);

  React.useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(zones));
    } catch {
      /* ignore */
    }
  }, [zones]);

  const homeZone = zones[0] ?? localZone;
  // Midnight of the viewed day in the home zone; each column is one absolute hour after it.
  const base = React.useMemo(
    () => addDays(startOfDay(inZone(now, homeZone)), dayOffset),
    [now, homeZone, dayOffset]
  );
  const instants = React.useMemo(() => HOURS.map((i) => addHours(base, i)), [base]);

  const nowIndex = dayOffset === 0 ? (now.getTime() - base.getTime()) / 3_600_000 : -1;
  const nowColumn = Math.floor(nowIndex);

  // Selected range as absolute instants; end is exclusive (worldtimebuddy slot semantics).
  const rangeStart = range ? addHours(base, range.start) : null;
  const rangeEnd = range ? addHours(base, range.end + 1) : null;

  const timeFmt = use24h ? 'HH:mm' : 'h:mm a';
  const rangeTimeFmt = use24h ? 'HH:mm' : 'h:mm a';

  const changeDay = (next: number) => {
    setDayOffset(next);
    setRange(null);
    dragAnchor.current = null;
    setDragging(false);
  };

  const handleDatePick = (date: Date | undefined) => {
    if (!date) return;
    // Compare calendar dates: the picked day against today's date in the home zone.
    const today = inZone(now, homeZone);
    changeDay(
      differenceInCalendarDays(
        new Date(date.getFullYear(), date.getMonth(), date.getDate()),
        new Date(today.getFullYear(), today.getMonth(), today.getDate())
      )
    );
  };

  /** "09:00 – 12:00", or "Thu 23:00 – Fri 02:00" when the range crosses midnight in that zone. */
  const zoneRangeLabel = (tz: string) => {
    if (!rangeStart || !rangeEnd) return '';
    const s = inZone(rangeStart, tz);
    const e = inZone(rangeEnd, tz);
    return isSameDay(s, e)
      ? `${format(s, rangeTimeFmt)} – ${format(e, rangeTimeFmt)}`
      : `${format(s, `EEE ${rangeTimeFmt}`)} – ${format(e, `EEE ${rangeTimeFmt}`)}`;
  };

  const [eventTitle, setEventTitle] = React.useState('Meeting');

  const buildRangeSummary = () => {
    if (!rangeStart || !rangeEnd) return '';
    return zones.map((tz) => {
      const s = inZone(rangeStart, tz);
      const e = inZone(rangeEnd, tz);
      const endFmt = isSameDay(s, e) ? rangeTimeFmt : `${dj.weekday} · ${rangeTimeFmt}`;
      return `${zoneLabel(tz)}: ${format(s, `${dj.weekday} · ${rangeTimeFmt}`)} – ${format(e, endFmt)} (${tz})`;
    }).join('\n');
  };

  /** The selected range as a calendar event (null with no selection), with every zone's local time in the description. */
  const calendarEvent: CalendarEvent | null =
    rangeStart && rangeEnd
      ? {
          title: eventTitle.trim() || 'Meeting',
          start: new Date(rangeStart.getTime()),
          end: new Date(rangeEnd.getTime()),
          details: `${buildRangeSummary()}

Planned with utilities.my/timezone-converter`,
        }
      : null;

  const downloadIcs = () => {
    if (!calendarEvent) return;
    const name = (eventTitle.trim() || 'meeting').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'meeting';
    downloadBlob(new Blob([buildIcs(calendarEvent)], { type: 'text/calendar;charset=utf-8' }), `${name}.ics`, isIOSOrSafari());
  };


  const addZone = (tz: string | null) => {
    if (!tz || zones.includes(tz)) return;
    setZones((prev) => [...prev, tz]);
  };
  const removeZone = (tz: string) => setZones((prev) => prev.filter((z) => z !== tz));
  const moveZone = (tz: string, dir: -1 | 1) => {
    setZones((prev) => {
      const i = prev.indexOf(tz);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };

  const comboItems = React.useMemo(
    () =>
      ALL_ZONES.filter((c) => !zones.includes(c.timezone)).map((c) => ({
        value: c.timezone,
        label: c.city,
        leading: <Flag emoji={c.flag} />,
        description: c.note ? `${c.country} · ${c.note}` : `${c.country} · ${c.timezone}`,
      })),
    [zones]
  );

  return (
    <>
      <Sidebar collapsible="icon" variant="inset" side="left">
        <SidebarContent />
      </Sidebar>
      <SidebarInset>
        <PageHeader icon={Globe} title="Timezone Converter" />

        <div className="flex flex-col p-4 lg:p-8">
          <div className="mx-auto w-full max-w-7xl space-y-8">
            <PageIntro title="Timezone Converter">Line up a whole day across timezones and spot the hours that work for everyone. Click or drag across hours to pick a time in every zone.</PageIntro>

            {/* Toolbar */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="w-full sm:w-96">
                <Combobox
                  items={comboItems}
                  placeholder="Add a city or timezone…"
                  onValueChange={addZone}
                  resetOnSelect
                  inputClassName="h-8 py-1 px-3 text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 text-sm mr-2">
                  <Switch id={`${fieldId}-24h`} checked={use24h} onCheckedChange={setUse24h} />
                  <Label htmlFor={`${fieldId}-24h`} className="cursor-pointer select-none">
                    24-hour
                  </Label>
                </div>
                <Button variant="outline" size="default" className="h-8" onClick={() => changeDay(dayOffset - 1)}>
                  <ArrowLeft className="h-4 w-4" /> Prev
                </Button>
                <Button
                  variant={dayOffset === 0 ? 'secondary' : 'outline'}
                  size="default"
                  className="h-8"
                  onClick={() => changeDay(0)}
                >
                  Today
                </Button>
                <Button variant="outline" size="default" className="h-8" onClick={() => changeDay(dayOffset + 1)}>
                  Next <ArrowRight className="h-4 w-4" />
                </Button>
                <Popover>
                  <PopoverTrigger render={<Button variant="outline" size="default" className="h-8" />}>
                    <CalendarIcon className="h-4 w-4" />
                    {format(base, dj.long)}
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={new Date(base.getFullYear(), base.getMonth(), base.getDate())}
                      onSelect={handleDatePick}
                      autoFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Grid */}
            <Card className="p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <div ref={gridRef} className="min-w-[800px] select-none">
                  {/* Hour ruler */}
                  <div className="flex border-b border-border bg-muted/30">
                    <div className="w-48 shrink-0 px-3 py-2 text-xs font-medium text-muted-foreground">
                      {format(base, dj.weekday)}
                    </div>
                    {HOURS.map((h) => (
                      <div
                        key={h}
                        className={cn(
                          'flex-1 text-center py-2 text-[11px] tabular-nums text-muted-foreground',
                          h === nowColumn && 'text-foreground font-semibold'
                        )}
                      >
                        {use24h ? String(h).padStart(2, '0') : hourRuler12(h)}
                      </div>
                    ))}
                  </div>

                  {/* Zone rows */}
                  <div className="relative">
                  {zones.map((tz, idx) => {
                    const city = findCityZone(tz);
                    const labelInstant = rangeStart ?? now;
                    const local = inZone(labelInstant, tz);
                    return (
                      <div key={tz} className="flex items-stretch group">
                        {/* Label */}
                        <div className={cn(
                          "w-48 shrink-0 px-3 py-2 flex flex-col justify-center gap-0.5",
                          idx !== zones.length - 1 && "border-b border-border"
                        )}>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Flag emoji={city?.flag} />
                            <span className="text-sm font-medium truncate">{zoneLabel(tz)}</span>
                            {idx === 0 && (
                              <span className="text-[11px] text-primary font-semibold">Home</span>
                            )}
                          </div>
                          {rangeStart && rangeEnd ? (
                            <div className="text-xs tabular-nums">
                              <span className="block font-medium text-primary">{zoneRangeLabel(tz)}</span>
                              <span className="block text-muted-foreground">GMT{gmtOffset(local)}</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums min-w-0">
                              <span className="text-foreground font-medium">{format(local, timeFmt)}</span>
                              <span className="shrink-0">GMT{gmtOffset(local)}</span>
                            </div>
                          )}
                          <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                            <button aria-label="Move up" onClick={() => moveZone(tz, -1)} className="text-muted-foreground hover:text-foreground disabled:opacity-30" disabled={idx === 0}>
                              <CaretUp className="h-3 w-3" />
                            </button>
                            <button aria-label="Move down" onClick={() => moveZone(tz, 1)} className="text-muted-foreground hover:text-foreground disabled:opacity-30" disabled={idx === zones.length - 1}>
                              <CaretDown className="h-3 w-3" />
                            </button>
                            <button aria-label="Remove" onClick={() => removeZone(tz)} className="text-muted-foreground hover:text-destructive">
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        {/* Hour cells */}
                        {instants.map((inst, i) => {
                          const cell = inZone(inst, tz);
                          const localHour = cell.getHours();
                          const isMidnight = localHour === 0;
                          const inRange = range != null && i >= range.start && i <= range.end;
                          return (
                            <Hint label={format(cell, `${dj.weekday} · ${rangeTimeFmt}`)} key={i}>
                              <button
                              onPointerDown={(e) => {
                                e.preventDefault();
                                startDrag(i);
                              }}
                              // Enter and Space arrive as a click with no pointer. Shift adds up to this hour.
                              onClick={(e) => {
                                if (e.detail !== 0) return;
                                setRange(e.shiftKey && range ? { start: Math.min(range.start, i), end: Math.max(range.end, i) } : { start: i, end: i });
                              }}
                              className={cn(
                                'flex-1 min-h-[3rem] flex flex-col items-center justify-center border-l border-l-border/50 text-xs tabular-nums transition-colors touch-none cursor-pointer',
                                idx !== zones.length - 1 && 'border-b border-b-border/50',
                                cellTone(localHour, i === nowColumn, inRange)
                              )}
                            >
                              <span>{use24h ? localHour : ((localHour % 12) || 12)}</span>
                              {isMidnight && (
                                <span className="text-[8px] text-muted-foreground leading-none mt-0.5">
                                  {format(cell, dj.dayMonth)}
                                </span>
                              )}
                            </button>
                            </Hint>
                          );
                        })}
                      </div>
                    );
                  })}

                  {/* Selected-range overlay - a single outline box (no fill) spanning every zone row. */}
                  {range && (
                    <div
                      className="pointer-events-none absolute inset-y-0 rounded-md border-2 border-primary/60"
                      style={{
                        left: `calc(${LABEL_W}px + (100% - ${LABEL_W}px) * ${range.start} / 24)`,
                        width: `calc((100% - ${LABEL_W}px) * ${range.end - range.start + 1} / 24)`,
                      }}
                    />
                  )}

                  {/* "Now" column overlay - same treatment, one column wide. */}
                  {nowColumn >= 0 && nowColumn < HOURS.length && (
                    <div
                      className="pointer-events-none absolute inset-y-0 rounded-md border-2 border-foreground/50"
                      style={{
                        left: `calc(${LABEL_W}px + (100% - ${LABEL_W}px) * ${nowColumn} / 24)`,
                        width: `calc((100% - ${LABEL_W}px) / 24)`,
                      }}
                    />
                  )}
                  </div>
                </div>
              </div>

              {/* Selection footer - always rendered so the table never moves. */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border bg-muted/30 px-4 py-2.5 min-h-12 text-sm">
                {rangeStart && rangeEnd && range ? (
                  <>
                    <div className="min-w-0">
                      <span className="font-medium text-foreground">
                        {format(inZone(rangeStart, homeZone), `${dj.weekday} · ${rangeTimeFmt}`)} –{' '}
                        {format(
                          inZone(rangeEnd, homeZone),
                          isSameDay(inZone(rangeStart, homeZone), inZone(rangeEnd, homeZone)) ? rangeTimeFmt : `${dj.weekday} · ${rangeTimeFmt}`
                        )}
                      </span>{' '}
                      <span className="text-muted-foreground">
                        in {zoneLabel(homeZone)} · {range.end - range.start + 1}h
                      </span>
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setRange(null)}>
                        <ArrowClockwise className="h-4 w-4" /> Clear selection
                      </Button>
                      <CopyButton
                        value={buildRangeSummary}
                        label="Copy all zones"
                        size="sm"
                        toastDescription="Time range copied for all zones."
                      />
                      <Popover>
                        <PopoverTrigger render={<Button variant="outline" size="sm" />}>
                          <CalendarPlus className="h-4 w-4" /> Add to calendar
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-72 space-y-3">
                          <div className="space-y-1.5">
                            <Label htmlFor={`${fieldId}-event`}>Event name</Label>
                            <Input id={`${fieldId}-event`} value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="Meeting" />
                          </div>
                          <div className="grid gap-1.5">
                            <a href={calendarEvent ? googleCalendarUrl(calendarEvent) : undefined} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'outline', size: 'sm', className: 'justify-start' })}>
                              Google Calendar
                            </a>
                            <a href={calendarEvent ? outlookUrl(calendarEvent, 'live') : undefined} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'outline', size: 'sm', className: 'justify-start' })}>
                              Outlook.com
                            </a>
                            <a href={calendarEvent ? outlookUrl(calendarEvent, 'office') : undefined} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'outline', size: 'sm', className: 'justify-start' })}>
                              Outlook (work or school)
                            </a>
                            <Button variant="outline" size="sm" className="justify-start" onClick={downloadIcs}>
                              <DownloadSimple className="h-4 w-4" /> Apple Calendar and others (.ics)
                            </Button>
                          </div>
                          <p className="text-xs text-muted-foreground">Google and Outlook open in a new tab with the event filled in. The .ics file opens in Apple Calendar or any other calendar app.</p>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </>
                ) : (
                  <span className="text-muted-foreground">
                    Click an hour, or drag across hours, to see that time in every zone.
                  </span>
                )}
              </div>
            </Card>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded bg-primary/15" /> Working hours (9–18)</span>
              <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded bg-muted" /> Daytime</span>
              <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded bg-background border border-border" /> Night</span>
              <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded ring-2 ring-foreground/50" /> Now</span>
              <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded bg-primary/30 ring-1 ring-primary/60" /> Selected range (drag to extend)</span>
            </div>
          </div>
        </div>
        <ToolMethodology />
      </SidebarInset>
    </>
  );
}
