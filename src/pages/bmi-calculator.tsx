import { ClearButton } from '@/components/ui/clear-button';
import React from "react";
import { Sidebar, SidebarInset } from "@/components/ui/sidebar";
import { SidebarContent } from "@/components/sidebar-content";
import { Pulse, Ruler, Scales, Sparkle, Info, ArrowDown, Heart, TrendUp, Warning, ArrowCounterClockwise, ShareNetwork } from '@phosphor-icons/react';
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NumberInput } from "@/components/ui/number-input";
import { useReducedMotion } from '@/lib/a11y-preferences';
import { useToolSettings } from "@/hooks/use-tool-settings";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useToast } from '@/hooks/use-toast';
import { PageHeader } from "@/components/page-header";
import { PageIntro } from '@/components/page-intro';

import { ToolMethodology } from '@/components/tool-methodology';
type UnitSystem = "metric" | "imperial";

const UNIT_SYSTEMS: { value: UnitSystem; label: React.ReactNode }[] = [
  { value: "metric", label: <div className="flex items-center gap-2"><Ruler className="h-4 w-4" /> Metric (kg, cm)</div> },
  { value: "imperial", label: <div className="flex items-center gap-2"><Scales className="h-4 w-4" /> Imperial (lb, ft/in)</div> },
];

function clamp(num: number, min: number, max: number) {
  return Math.min(max, Math.max(min, num));
}

type BmiStandard = "who" | "asian";

// Category lower bounds. WHO international cut-offs, and the lower action
// points from the WHO expert consultation for Asian populations (Lancet 2004),
// which Malaysia's Clinical Practice Guidelines on obesity adopt.
const BMI_STANDARDS: Record<BmiStandard, { label: string; short: string; underweight: number; overweight: number; obese: number }> = {
  who: { label: "WHO (international)", short: "WHO", underweight: 18.5, overweight: 25, obese: 30 },
  asian: { label: "Asian (WHO 2004 / Malaysia CPG)", short: "Asian", underweight: 18.5, overweight: 23, obese: 27.5 },
};

function classifyBMI(bmi: number, standard: BmiStandard) {
  const t = BMI_STANDARDS[standard];
  if (!isFinite(bmi) || bmi <= 0) return { label: "-", color: "", hint: "Enter height and weight", icon: null };
  if (bmi < t.underweight) return { label: "Underweight", color: "text-chart-3", hint: "Below healthy range", icon: ArrowDown };
  if (bmi < t.overweight) return { label: "Healthy", color: "text-primary", hint: "Within healthy range", icon: Heart };
  if (bmi < t.obese) return { label: "Overweight", color: "text-warning", hint: "Above healthy range", icon: TrendUp };
  return { label: "Obesity", color: "text-destructive", hint: "Significantly above healthy range", icon: Warning };
}

const STORAGE_KEY = "utilities.bmi-calculator";

interface InitialFields {
  /** From a shared link rather than your own saved numbers. */
  shared: boolean;
  unitSystem: UnitSystem | null;
  standard: BmiStandard;
  heightCm: string;
  weightKg: string;
  heightFt: string;
  heightIn: string;
  weightLb: string;
}

/**
 * The saved draft and any shared-link query parameters, read once as the
 * initial state. These used to arrive from two mount effects, which meant the
 * form rendered empty first and then repopulated. Query parameters win so a
 * shared link opens showing what was shared.
 */
function readInitialFields(): InitialFields {
  let saved: Record<string, unknown> = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) saved = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    // A malformed draft just means we start empty.
  }

  const params = new URLSearchParams(window.location.search);

  // shareBMI always sets `u`, so a valid unit parameter means this is a shared
  // link. That makes the URL authoritative: measurements the sharer left out
  // stay empty rather than being filled from the recipient's own draft, which
  // would otherwise show one person's height against another's weight.
  const unitParam = params.get("u");
  const sharedUnit: UnitSystem | null =
    unitParam === "metric" || unitParam === "imperial" ? unitParam : null;

  const pick = (param: string, key: keyof InitialFields) => {
    const fromUrl = params.get(param);
    if (fromUrl) return fromUrl;
    if (sharedUnit) return "";
    // The draft is whatever was in storage, so only take scalars; anything
    // else would stringify to "[object Object]" and land in the input.
    const stored = saved[key];
    return typeof stored === "string" || typeof stored === "number" ? String(stored) : "";
  };

  const storedUnit = saved.unitSystem;
  const unitSystem: UnitSystem | null =
    sharedUnit ?? (storedUnit === "metric" || storedUnit === "imperial" ? storedUnit : null);

  const standardParam = params.get("s");
  const standard: BmiStandard =
    standardParam === "asian" || standardParam === "who"
      ? standardParam
      : saved.standard === "asian" ? "asian" : "who";

  return {
    shared: sharedUnit !== null,
    unitSystem,
    standard,
    heightCm: pick("h", "heightCm"),
    weightKg: pick("w", "weightKg"),
    heightFt: pick("ft", "heightFt"),
    heightIn: pick("in", "heightIn"),
    weightLb: pick("lb", "weightLb"),
  };
}

export default function BmiCalculatorPage() {
  const { formatNumber } = useToolSettings();
  const [initial] = React.useState(readInitialFields);
  // A shared link or the saved draft decides; otherwise start in metric.
  const initialUnit: UnitSystem = initial.unitSystem ?? "metric";

  const [unitSystem, setUnitSystem] = React.useState<UnitSystem>(initialUnit);
  const [standard, setStandard] = React.useState<BmiStandard>(initial.standard);
  const t = BMI_STANDARDS[standard];
  const [heightCm, setHeightCm] = React.useState<string>(initial.heightCm);
  const [weightKg, setWeightKg] = React.useState<string>(initial.weightKg);
  const [heightFt, setHeightFt] = React.useState<string>(initial.heightFt);
  const [heightIn, setHeightIn] = React.useState<string>(initial.heightIn);
  const [weightLb, setWeightLb] = React.useState<string>(initial.weightLb);

  /** Someone else's numbers from a link, as they arrived. They aren't saved over yours unless you change them. */
  const linkedRef = React.useRef<string | null>(null);
  const editedRef = React.useRef(false);
  React.useEffect(() => {
    const data = JSON.stringify({ unitSystem, standard, heightCm, weightKg, heightFt, heightIn, weightLb });
    if (initial.shared && linkedRef.current === null && !editedRef.current) linkedRef.current = data;
    if (!editedRef.current && data === linkedRef.current) return;
    editedRef.current = true;
    try { localStorage.setItem(STORAGE_KEY, data); } catch {}
  }, [initial.shared, unitSystem, standard, heightCm, weightKg, heightFt, heightIn, weightLb]);

  const bmi = React.useMemo(() => {
    if (unitSystem === "metric") {
      const hCm = parseFloat(heightCm);
      const wKg = parseFloat(weightKg);
      if (hCm > 0 && wKg > 0) {
        const hM = hCm / 100;
        return wKg / (hM * hM);
      }
    } else {
      const ft = parseFloat(heightFt) || 0;
      const inches = parseFloat(heightIn) || 0;
      const totalIn = ft * 12 + inches;
      const wLb = parseFloat(weightLb);
      if (totalIn > 0 && wLb > 0) {
        return (703 * wLb) / (totalIn * totalIn);
      }
    }
    return NaN;
  }, [unitSystem, heightCm, weightKg, heightFt, heightIn, weightLb]);

  const display = Number.isFinite(bmi) ? bmi : NaN;
  const rounded = Number.isFinite(display) ? Math.round(display * 10) / 10 : NaN;
  // By the number on screen, so 24.98 isn't "25.0" and healthy at once.
  const cls = classifyBMI(rounded, standard);

  const heightMeters = React.useMemo(()=>{
    if (unitSystem==='metric') { const hCm=parseFloat(heightCm); return hCm>0? hCm/100: NaN; }
    const ft=parseFloat(heightFt)||0; const inches=parseFloat(heightIn)||0; const totalIn=ft*12+inches; return totalIn>0? totalIn*0.0254: NaN;
  }, [unitSystem, heightCm, heightFt, heightIn]);
  
  const weightKgVal = React.useMemo(()=>{
    if (unitSystem==='metric') { const w=parseFloat(weightKg); return w>0? w: NaN; }
    const w=parseFloat(weightLb); return w>0? w*0.45359237: NaN;
  }, [unitSystem, weightKg, weightLb]);
  
  const heightInches = React.useMemo(()=> isFinite(heightMeters) ? heightMeters / 0.0254 : NaN, [heightMeters]);
  const weightLbVal = React.useMemo(()=> isFinite(weightKgVal) ? weightKgVal / 0.45359237 : NaN, [weightKgVal]);
  const healthyMax = Math.round((t.overweight - 0.1) * 10) / 10;
  const idealMin = isFinite(heightMeters) ? t.underweight * heightMeters * heightMeters : NaN;
  const idealMax = isFinite(heightMeters) ? healthyMax * heightMeters * heightMeters : NaN;
  // BMI Prime is BMI over the upper limit of the healthy range.
  const bmiPrime = isFinite(display) ? display / t.overweight : NaN;
  const midpoint = isFinite(idealMin) && isFinite(idealMax) ? (idealMin+idealMax)/2 : NaN;
  const deltaFromMid = isFinite(weightKgVal) && isFinite(midpoint) ? weightKgVal - midpoint : NaN;

  const bands = [
    { label: "Underweight", from: 0, to: t.underweight, color: "bg-chart-3/70" },
    { label: "Healthy", from: t.underweight, to: t.overweight, color: "bg-primary/70" },
    { label: "Overweight", from: t.overweight, to: t.obese, color: "bg-warning/70" },
    { label: "Obesity", from: t.obese, to: 40, color: "bg-destructive/70" },
  ];

  const warnings: string[] = [];
  if (isFinite(heightMeters)) {
    if (heightMeters < 1.2) warnings.push('Height entered is quite short; ensure units are correct.');
    else if (heightMeters > 2.2) warnings.push('Height entered is unusually tall.');
  }
  if (isFinite(weightKgVal)) {
    if (weightKgVal < 35) warnings.push('Weight seems very low; double‑check units.');
    else if (weightKgVal > 180) warnings.push('Weight is high; ensure it is accurate.');
  }

  // toast
  const { toast } = useToast();

  const hasInputs = [heightCm, heightFt, heightIn, weightKg, weightLb].some(v=> v);

  const handleReset = () => {
    setHeightCm(''); setWeightKg(''); setHeightFt(''); setHeightIn(''); setWeightLb('');
  };

  const shareBMI = async () => {
    if (!Number.isFinite(rounded)) return;
    const params = new URLSearchParams();
    if (unitSystem==='metric') { if (heightCm) params.set('h', heightCm); if (weightKg) params.set('w', weightKg); }
    else { if (heightFt) params.set('ft', heightFt); if (heightIn) params.set('in', heightIn); if (weightLb) params.set('lb', weightLb); }
    params.set('u', unitSystem);
    if (standard !== 'who') params.set('s', standard);
    const url = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    const text = `My BMI is ${formatNumber(rounded, 1, 1)} (${cls.label}, ${t.short} cut-offs). ${url}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: 'BMI Result', text, url });
        toast({ title: 'Shared', description: 'BMI result shared.' });
        return;
      } catch (e) {
        // Closing the share sheet isn't a request to copy.
        if (e instanceof DOMException && e.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      toast({ title: 'Copied', description: 'BMI result copied to clipboard.' });
    } catch {
      toast({ title: 'Share failed', description: 'Unable to share or copy the BMI result.', variant: 'destructive' });
    }
  };

  // Shared-link query parameters are read in readInitialFields above.

  const pct = Number.isFinite(display) ? clamp((display / 40) * 100, 0, 100) : 0;

  const abnormal = React.useMemo(() => {
    let hMeters = 0;
    let wKg = 0;
    if (unitSystem === "metric") {
      const hCm = parseFloat(heightCm);
      const w = parseFloat(weightKg);
      if (hCm > 0) hMeters = hCm / 100;
      if (w > 0) wKg = w;
    } else {
      const ft = parseFloat(heightFt) || 0;
      const inches = parseFloat(heightIn) || 0;
      const totalIn = ft * 12 + inches;
      if (totalIn > 0) hMeters = totalIn * 0.0254;
      const w = parseFloat(weightLb);
      if (w > 0) wKg = w * 0.45359237;
    }
    if (!hMeters && !wKg) return null;
    if (hMeters > 3.0) return "so-tall";
    if (wKg > 500) return "so-heavy";
    return null;
  }, [unitSystem, heightCm, weightKg, heightFt, heightIn, weightLb]);

  const reducedMotion = useReducedMotion();
  const lastAbnormalRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (abnormal && abnormal !== lastAbnormalRef.current && !reducedMotion) {
      lastAbnormalRef.current = abnormal;
      import("canvas-confetti").then((mod) => {
        const confetti = (mod.default || mod) as unknown as ((opts?: { particleCount?: number; spread?: number; startVelocity?: number; scalar?: number; origin?: { x?: number; y?: number } }) => void);
        try {
          confetti({ particleCount: 80, spread: 70, startVelocity: 35, scalar: 0.8, origin: { y: 0.2 } });
        } catch {}
      }).catch(() => {});
    }
    if (!abnormal) lastAbnormalRef.current = null;
  }, [abnormal, reducedMotion]);

  return (
    <>
      <Sidebar collapsible="icon" variant="inset" side="left">
        <SidebarContent />
      </Sidebar>
      <SidebarInset>
        <PageHeader icon={Pulse} title="BMI Calculator" />

        <div className="flex flex-col p-4 lg:p-8">
          <div className="mx-auto w-full max-w-7xl space-y-8">
            <PageIntro title="BMI Calculator">See where your height and weight land on the BMI scale, in metric or imperial, with WHO or Asian cut-offs.</PageIntro>

            <div>
              <Card className="w-full shadow-sm">
                <CardContent className="space-y-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
                    <div className="w-full sm:w-60">
                      <Label className="mb-1.5 block">Units</Label>
                      <Select items={UNIT_SYSTEMS} value={unitSystem} onValueChange={(v: UnitSystem) => setUnitSystem(v)}>
                        <SelectTrigger><SelectValue placeholder="Select units" /></SelectTrigger>
                        <SelectContent>
                          {UNIT_SYSTEMS.map((u) => (
                            <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="w-full sm:w-72">
                      <Label htmlFor="bmiStandard" className="mb-1.5 block">Cut-offs</Label>
                      <Select items={(Object.keys(BMI_STANDARDS) as BmiStandard[]).map((k) => ({ value: k, label: BMI_STANDARDS[k].label }))} value={standard} onValueChange={(v: BmiStandard) => setStandard(v)}>
                        <SelectTrigger id="bmiStandard"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {(Object.keys(BMI_STANDARDS) as BmiStandard[]).map((k) => (
                            <SelectItem key={k} value={k}>{BMI_STANDARDS[k].label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex flex-row w-full gap-2 sm:w-auto sm:flex-1 sm:min-w-72">
                      <ClearButton onClear={handleReset} hasContent={hasInputs} label="Reset" icon={ArrowCounterClockwise} size="default" className="h-8 flex-1 sm:flex-initial sm:w-auto" confirmTitle="Reset your measurements?" confirmDescription="This clears the height and weight you entered." />
                      <CopyButton
                        value={() => `BMI: ${formatNumber(rounded, 1, 1)} (${cls.label}, ${t.short} cut-offs)`}
                        label="Copy BMI"
                        toastDescription="BMI result copied to clipboard."
                        disabled={!Number.isFinite(rounded)}
                        className="h-8 flex-1 sm:flex-initial"
                      />
                      <Button type="button" variant="outline" onClick={shareBMI} disabled={!Number.isFinite(rounded)} className="h-8 flex-1 sm:flex-initial sm:w-auto"><ShareNetwork className="h-4 w-4" /> <span className="hidden sm:inline">Share</span></Button>
                    </div>
                  </div>

                  {unitSystem === "metric" ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="heightCm" className="mb-1.5 block">Height (cm)</Label>
                        <NumberInput id="heightCm" placeholder="e.g., 170" value={heightCm} onValueChange={setHeightCm} />
                        {isFinite(heightMeters) && <p className="mt-1 text-[11px] text-muted-foreground">≈ {formatNumber(heightMeters, 2, 2)} m / {formatNumber(heightInches, 1, 1)} in</p>}
                      </div>
                      <div>
                        <Label htmlFor="weightKg" className="mb-1.5 block">Weight (kg)</Label>
                        <NumberInput id="weightKg" placeholder="e.g., 65" value={weightKg} onValueChange={setWeightKg} />
                        {isFinite(weightKgVal) && <p className="mt-1 text-[11px] text-muted-foreground">≈ {formatNumber(weightLbVal, 1, 1)} lb</p>}
                      </div>
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <Label htmlFor="heightFt" className="mb-1.5 block">Height (ft)</Label>
                        <NumberInput id="heightFt" placeholder="e.g., 5" value={heightFt} onValueChange={setHeightFt} />
                      </div>
                      <div>
                        <Label htmlFor="heightIn" className="mb-1.5 block">Height (in)</Label>
                        <NumberInput id="heightIn" placeholder="e.g., 7" value={heightIn} onValueChange={setHeightIn} />
                      </div>
                      <div>
                        <Label htmlFor="weightLb" className="mb-1.5 block">Weight (lb)</Label>
                        <NumberInput id="weightLb" placeholder="e.g., 150" value={weightLb} onValueChange={setWeightLb} />
                        {isFinite(weightLbVal) && <p className="mt-1 text-[11px] text-muted-foreground">≈ {formatNumber(weightKgVal, 1, 1)} kg</p>}
                      </div>
                    </div>
                  )}

                  <div className="space-y-5">
                    <div className="flex items-center gap-3 flex-wrap">
                      <div className="text-2xl sm:text-3xl md:text-4xl font-medium tabular-nums">{Number.isFinite(rounded) ? formatNumber(rounded, 1, 1) : "-"}</div>
                      <Badge variant="secondary" className="text-xs md:text-sm flex items-center gap-1">
                        {cls.icon && React.createElement(cls.icon, { className: "h-3.5 w-3.5" })}
                        <span>{cls.label}</span>
                      </Badge>
                      <span className={cn("text-xs md:text-sm text-muted-foreground", cls.color)}>{cls.hint}</span>
                    </div>

                    {Number.isFinite(display) && isFinite(idealMin) && isFinite(idealMax) && (
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span>Ideal range: {formatNumber(idealMin, 1, 1)}–{formatNumber(idealMax, 1, 1)} kg</span>
                        {isFinite(deltaFromMid) && Math.abs(deltaFromMid) > 0.5 && (
                          <span className="text-[11px]">Δ from midpoint: {deltaFromMid>0?'+':''}{formatNumber(deltaFromMid, 1, 1)} kg</span>
                        )}
                        {isFinite(bmiPrime) && <span>BMI Prime: {formatNumber(bmiPrime, 2, 2)}</span>}
                      </div>
                    )}

                    <div className="space-y-1">
                      <div className="relative w-full">
                        <div className="relative h-3 sm:h-4 w-full overflow-hidden bg-muted/40">
                          {bands.map((band) => (
                            <div key={band.label} className={cn("absolute inset-y-0", band.color)} style={{ left: `${(band.from/40)*100}%`, width: `${((band.to-band.from)/40)*100}%` }} />
                          ))}
                        </div>
                        <div className="absolute top-[-4px] sm:top-[-5px] bottom-[-4px] sm:bottom-[-5px] w-0.5 bg-foreground/80" style={{ left: `calc(${pct}% - 1px)` }} aria-hidden />
                      </div>
                      <div className="relative h-4 text-[11px] text-muted-foreground">
                        {[0, t.underweight, t.overweight, t.obese, 40].map((value) => ({ value, label: value === 40 ? '40+' : formatNumber(value, 1) })).map((tick) => {
                          const left = clamp((tick.value / 40) * 100, 0, 100);
                          const transform = left === 0 ? 'translateX(0%)' : left === 100 ? 'translateX(-100%)' : 'translateX(-50%)';
                          return (
                            <React.Fragment key={tick.label}>
                              <span className="absolute -top-2 h-2 w-px bg-foreground/40" style={{ left: `${left}%`, transform: 'translateX(-50%)' }} aria-hidden />
                              <span className="absolute top-0 select-none" style={{ left: `${left}%`, transform }}>{tick.label}</span>
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {bands.map((band) => (
                        <span key={band.label} className="inline-flex items-center gap-1.5">
                          <span aria-hidden className={cn("size-2 rounded-full", band.color)} />
                          {band.label}
                        </span>
                      ))}
                    </div>

                    <p className="text-xs text-muted-foreground flex items-center gap-2">
                      <Info className="h-3.5 w-3.5" />
                      Healthy BMI range ({t.short} cut-offs): {formatNumber(t.underweight, 1)} – {formatNumber(healthyMax, 1)}. BMI is a screening tool and does not directly measure body fat or health.
                    </p>

                    {warnings.length>0 && (
                      <div className="space-y-1">
                        {warnings.map((w,i)=>(<p key={i} className="text-[11px] text-warning">{w}</p>))}
                      </div>
                    )}

                    {abnormal && (
                      <Alert className="mt-2 text-xs">
                        <AlertDescription className="flex items-start gap-2">
                          <Sparkle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                          <span>
                            Those numbers look unusual for humans.
                            {abnormal === "so-tall" && " Measuring a skyscraper?"}
                            {abnormal === "so-heavy" && " Maybe that's a truck."}
                          </span>
                        </AlertDescription>
                      </Alert>
                    )}

                    <Accordion className="w-full mt-4 border rounded-md">
                      <AccordionItem value="disc" className="border-none">
                        <AccordionTrigger className="px-4">Disclaimers</AccordionTrigger>
                        <AccordionContent className="px-4 pt-0 space-y-2">
                          <p className="text-xs">1. Athletes and very muscular individuals may have elevated BMI despite low body fat.</p>
                          <p className="text-xs">2. BMI thresholds differ for children and teens; use age- and sex-specific percentiles.</p>
                          <p className="text-xs">3. Not a diagnostic tool; consult healthcare providers for personalized assessment.</p>
                          <p className="text-xs">4. Pregnancy changes body composition; standard BMI categories may not apply.</p>
                        </AccordionContent>
                      </AccordionItem>
                    </Accordion>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
        <ToolMethodology />
      </SidebarInset>
    </>
  );
}
