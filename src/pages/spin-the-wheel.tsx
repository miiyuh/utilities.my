import { ClearButton } from '@/components/ui/clear-button';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { ArrowCounterClockwise, Plus, Disc, Shuffle, X, SortAscending, Upload, Download, ShareNetwork } from '@phosphor-icons/react';
import { Sidebar, SidebarInset } from "@/components/ui/sidebar";
import { SidebarContent } from "@/components/sidebar-content";
import { SpinWheel } from '@/components/spin-wheel';
import { Checkbox } from '@/components/ui/checkbox';
import { PageHeader } from "@/components/page-header";
import { PageIntro } from '@/components/page-intro';
import { ToolMethodology } from '@/components/tool-methodology';
import { StickyColumn } from '@/components/sticky-column';
import { shuffleInPlace } from '@/lib/random';
import { wheelItems, wheelLinkList, wheelLinkValue, withoutWinner } from '@/lib/wheel-list';
import { useFileIntake } from '@/hooks/use-file-intake';
import { toolAccepts } from '@/lib/tools';
const DEFAULT_ITEMS = [
  "Sushi", "Ramen", "Tempura", "Katsudon", "Takoyaki", "Okonomiyaki", // Japanese
  "Nasi Lemak", "Char Kuey Teow", "Roti Canai", "Satay", "Laksa", "Hainanese Chicken Rice" // Malaysian
];
const PRESETS: Record<string,string[]> = {
  "Lunch": DEFAULT_ITEMS,
  "Yes/No": ["Yes","No"],
  "Numbers 1-10": Array.from({length:10},(_,i)=> String(i+1)),
};

interface Wheel {
  itemsInput: string;
  winners: string[];
  removeAfterWin: boolean;
  trimLines: boolean;
  removeDuplicates: boolean;
}

/** Your saved wheel, or the default one. */
function savedWheel(): Wheel {
  const wheel: Wheel = { itemsInput: DEFAULT_ITEMS.join("\n"), winners: [], removeAfterWin: false, trimLines: true, removeDuplicates: false };
  try {
    const on = (key: string, fallback: boolean) => {
      const saved = localStorage.getItem(key);
      return saved ? saved === '1' : fallback;
    };
    // An empty list is a saved list too: you cleared it.
    wheel.itemsInput = localStorage.getItem('spinwheel.items') ?? wheel.itemsInput;
    wheel.removeAfterWin = on('spinwheel.removeAfterWin', wheel.removeAfterWin);
    wheel.trimLines = on('spinwheel.trimLines', wheel.trimLines);
    wheel.removeDuplicates = on('spinwheel.removeDuplicates', wheel.removeDuplicates);
    const winners: unknown = JSON.parse(localStorage.getItem('spinwheel.winners') ?? '[]');
    if (Array.isArray(winners)) wheel.winners = winners.map(String);
  } catch {
    // Storage is blocked or damaged: start from what could be read.
  }
  return wheel;
}

function saveWheel(wheel: Wheel) {
  try {
    localStorage.setItem('spinwheel.items', wheel.itemsInput);
    localStorage.setItem('spinwheel.winners', JSON.stringify(wheel.winners));
    localStorage.setItem('spinwheel.removeAfterWin', wheel.removeAfterWin ? '1' : '0');
    localStorage.setItem('spinwheel.trimLines', wheel.trimLines ? '1' : '0');
    localStorage.setItem('spinwheel.removeDuplicates', wheel.removeDuplicates ? '1' : '0');
  } catch {
    // Storage is blocked or full: the wheel still works for this visit.
  }
}

export default function SpinTheWheelPage() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [initial] = useState(() => {
    const shared = searchParams.get('items');
    return shared ? { ...savedWheel(), itemsInput: wheelLinkList(shared), winners: [], shared: true } : { ...savedWheel(), shared: false };
  });
  /** True while showing a list from a link. Nothing is saved then, so your own wheel is kept. */
  const [shared, setShared] = useState(initial.shared);
  const [itemsInput, setItemsInput] = useState(initial.itemsInput);
  const [winners, setWinners] = useState<string[]>(initial.winners);
  const [removeAfterWin, setRemoveAfterWin] = useState(initial.removeAfterWin);
  const [trimLines, setTrimLines] = useState(initial.trimLines);
  const [removeDuplicates, setRemoveDuplicates] = useState(initial.removeDuplicates);

  const items = useMemo(() => wheelItems(itemsInput, { trim: trimLines, dedupe: removeDuplicates }), [itemsInput, trimLines, removeDuplicates]);

  useEffect(() => {
    if (!shared) saveWheel({ itemsInput, winners, removeAfterWin, trimLines, removeDuplicates });
  }, [shared, itemsInput, winners, removeAfterWin, trimLines, removeDuplicates]);

  /** The wait before a winner leaves the list. */
  const removal = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Changes to give a fresh wheel, which drops a spin still running. */
  const [wheelId, setWheelId] = useState(0);

  /** Leaves the shared list: keeps it as your own, or goes back to the wheel you had. */
  const leaveShared = (keep: boolean) => {
    if (!keep) {
      // A spin or removal under way belongs to the shared list, not to yours.
      clearTimeout(removal.current);
      setWheelId((id) => id + 1);
      const own = savedWheel();
      setItemsInput(own.itemsInput);
      setWinners(own.winners);
      setRemoveAfterWin(own.removeAfterWin);
      setTrimLines(own.trimLines);
      setRemoveDuplicates(own.removeDuplicates);
    }
    setShared(false);
    setSearchParams({}, { replace: true });
  };

  const handleSpin = (winner: string) => {
    // Add winner to history
    setWinners((prev) => [...prev, winner]);
    
    // Show celebration toast
    toast({
      title: "Winner",
      description: `${winner} was selected`,
      duration: 4000,
    });

    // Remove winner if option is enabled
    if (removeAfterWin) {
      removal.current = setTimeout(() => {
        setItemsInput((prev) => withoutWinner(prev, winner, { trim: trimLines, dedupe: removeDuplicates }));
      }, 1500); // Delay to allow celebration to finish
    }
  };

  const handleClear = () => {
    setItemsInput('');
    setWinners([]);
  };

  const handleReset = () => {
    setItemsInput(DEFAULT_ITEMS.join("\n"));
    setWinners([]);
  };

  const handleAddItem = () => {
    const newItem = `Item ${items.length + 1}`;
    setItemsInput(prev => prev ? `${prev}\n${newItem}` : newItem);
  };

  const handleShuffle = () => {
    setItemsInput(shuffleInPlace(items.slice()).join('\n'));
  };

  const handleDedupe = () => {
    const arr = items;
    const seen = new Set<string>();
    const uniq = arr.filter(l=>{ const k=l.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true;});
    setItemsInput(uniq.join('\n'));
    toast({ title: 'Removed duplicates', description: `${arr.length-uniq.length} duplicate${arr.length-uniq.length===1?'':'s'} removed.` });
  };

  const naturalCompare = (a:string,b:string) => {
    const ax = a.match(/(\d+|\D+)/g) || [a];
    const bx = b.match(/(\d+|\D+)/g) || [b];
    const len = Math.max(ax.length,bx.length);
    for(let i=0;i<len;i++){
      const as = ax[i] ?? '';
      const bs = bx[i] ?? '';
      const an = /^\d+$/.test(as)? Number(as): NaN;
      const bn = /^\d+$/.test(bs)? Number(bs): NaN;
      if (!Number.isNaN(an) && !Number.isNaN(bn)) { if (an!==bn) return an-bn; }
      const cmp = as.localeCompare(bs);
      if (cmp!==0) return cmp;
    }
    return 0;
  };

  const handleSortAZ = () => {
    const arr = items.slice().sort((a,b)=> naturalCompare(a.toLowerCase(), b.toLowerCase()));
    setItemsInput(arr.join('\n'));
  };
  const handleSortZA = () => {
    const arr = items.slice().sort((a,b)=> -naturalCompare(a.toLowerCase(), b.toLowerCase()));
    setItemsInput(arr.join('\n'));
  };

  const handleImport = async (file: File) => {
    const text = await file.text();
    setItemsInput(text.replace(/\r\n?/g,'\n'));
    toast({ title: 'List imported', description: `${text.split(/\r?\n/).length} lines` });
  };
  // Choose a file, or receive one from another tool, with the same checks everywhere.
  const { open: chooseFile, inputProps: fileInputProps } = useFileIntake({
    accepts: toolAccepts('/spin-the-wheel'),
    handoff: '/spin-the-wheel',
    onFiles: (files, problems) => {
      if (files[0]) void handleImport(files[0]);
      else if (problems[0]) toast({ title: "Couldn't open that file", description: problems[0], variant: 'destructive' });
    },
  });
  const handleExport = () => {
    const blob = new Blob([items.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href=url; a.download='wheel-items.txt'; a.click(); URL.revokeObjectURL(url);
  };
  const handleExportWinners = () => {
    const text = winners.map((w,i)=> `${i+1},${w}`).join('\n');
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href=url; a.download='wheel-winners.csv'; a.click(); URL.revokeObjectURL(url);
  };
  const handleShare = async () => {
    const url = `${window.location.origin}${window.location.pathname}?items=${encodeURIComponent(wheelLinkValue(items))}`;
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: 'Share link copied', description: 'Anyone with the link will see your list preloaded.' });
    } catch {
      toast({ title: "Couldn't copy the link", description: 'Your browser blocked copying.', variant: 'destructive' });
    }
  };

  return (
    <>
      <Sidebar collapsible="icon" variant="inset" side="left">
        <SidebarContent />
      </Sidebar>
      <SidebarInset>
        <PageHeader icon={Disc} title="Spin the Wheel" />
        
        <div className="flex flex-col p-4 lg:p-8">
          <div className="mx-auto w-full max-w-7xl space-y-8">
            {/* Big heading */}
            <PageIntro title="Spin the Wheel">Can&apos;t decide? Add your options and let the wheel pick one, fairly.</PageIntro>

            {shared && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/40 p-3 text-sm">
                <p>This list came from a link. Your own wheel is still saved.</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => leaveShared(false)}>Back to my wheel</Button>
                  <ClearButton
                    onClear={() => leaveShared(true)}
                    hasContent
                    label="Keep this list"
                    icon={Download}
                    confirmTitle="Replace your own wheel?"
                    confirmDescription="This list takes the place of the one you saved, and your winner history is cleared."
                    confirmLabel="Replace"
                  />
                </div>
              </div>
            )}

            {/* Main Content */}
            <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
              {/* Wheel Section */}
              <StickyColumn>
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="flex items-center gap-2">
                        <Disc className="h-5 w-5" aria-hidden />
                        Wheel
                      </CardTitle>
                      <Badge variant="secondary">
                        {items.length} {items.length === 1 ? 'option' : 'options'}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex justify-center items-center w-full">
                      <SpinWheel
                        key={wheelId}
                        items={items}
                        onSpin={handleSpin}
                        disabled={items.length < 2}
                      />
                    </div>
                    {items.length < 2 && (
                      <div className="mt-6 p-4 bg-warning/10 border border-warning/30 rounded-lg">
                        <p className="text-sm text-yellow-800 dark:text-yellow-200 text-center">
                          Add at least 2 items to spin the wheel.
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </StickyColumn>

              {/* Controls Section */}
              <Card>
                <CardHeader>
                  <CardTitle>Items and controls</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Import/Export/Share Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    <input {...fileInputProps} className="hidden" />
                    <Button variant="outline" size="sm" onClick={chooseFile}>
                      <Download className="w-4 h-4 mr-2" /> Import
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleExport} disabled={!items.length}>
                      <Upload className="w-4 h-4 mr-2" /> Export
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleShare} disabled={!items.length}>
                      <ShareNetwork className="w-4 h-4 mr-2" /> Share
                    </Button>
                  </div>

                  {/* Items Input */}
                  <div className="space-y-2">
                    <Label htmlFor="itemsInput">Items (one per line)</Label>
                    <Textarea
                      id="itemsInput"
                      rows={8}
                      value={itemsInput}
                      onChange={(e) => setItemsInput(e.target.value)}
                      className="resize-none font-mono text-sm h-48"
                      placeholder="Enter your options here...&#10;Example:&#10;Pizza&#10;Burgers&#10;Sushi&#10;Pasta"
                    />
                  </div>

                  {/* Settings */}
                  <div className="space-y-4">
                    <h4 className="text-sm font-medium">Settings</h4>
                    <div className="grid grid-cols-1 gap-3">
                      <div className="flex items-center space-x-2">
                        <Checkbox id="trimLines" checked={trimLines} onCheckedChange={setTrimLines} />
                        <Label htmlFor="trimLines" className="text-sm cursor-pointer">Trim each line</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Checkbox id="removeDup" checked={removeDuplicates} onCheckedChange={setRemoveDuplicates} />
                        <Label htmlFor="removeDup" className="text-sm cursor-pointer">Remove duplicates</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Checkbox id="removeAfterWin" checked={removeAfterWin} onCheckedChange={setRemoveAfterWin} />
                        <Label htmlFor="removeAfterWin" className="text-sm cursor-pointer">Remove winners automatically</Label>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="space-y-4">
                    <h4 className="text-sm font-medium">Actions</h4>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={handleAddItem}>
                        <Plus className="w-4 h-4 mr-1" /> Add Item
                      </Button>
                      <Button variant="outline" size="sm" onClick={handleShuffle} disabled={items.length<2}>
                        <Shuffle className="w-4 h-4 mr-1"/> Shuffle
                      </Button>
                      <Button variant="outline" size="sm" onClick={handleDedupe} disabled={items.length<2}>
                        <X className="w-4 h-4 mr-1"/> Dedupe
                      </Button>
                      <Button variant="outline" size="sm" onClick={handleSortAZ} disabled={items.length<2}>
                        <SortAscending className="w-4 h-4 mr-1 rotate-90"/> A→Z
                      </Button>
                      <Button variant="outline" size="sm" onClick={handleSortZA} disabled={items.length<2}>
                        <SortAscending className="w-4 h-4 mr-1 -rotate-90"/> Z→A
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <ClearButton
                        onClear={handleReset}
                        hasContent={itemsInput !== DEFAULT_ITEMS.join("\n") || winners.length > 0}
                        label="Reset"
                        icon={ArrowCounterClockwise}
                        confirmTitle="Reset the wheel?"
                        confirmDescription="This replaces your items with the default list and clears the winner history."
                      />
                      <ClearButton
                        onClear={handleClear}
                        hasContent={Boolean(itemsInput) || winners.length > 0}
                        label="Clear All"
                        confirmTitle="Clear all items?"
                        confirmDescription="This removes every item and the winner history. It can't be undone."
                      />
                    </div>
                  </div>

                  {/* Quick Presets */}
                  <div className="space-y-4">
                    <h4 className="text-sm font-medium">Quick Presets</h4>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(PRESETS).map(([k,v])=> (
                        <Button key={k} variant="secondary" size="sm" onClick={()=> setItemsInput(v.join('\n'))}>
                          {k}
                        </Button>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Winner History */}
            {winners.length > 0 && (
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>Winner history ({winners.length})</CardTitle>
                    <div className="flex flex-wrap items-center gap-2">
                      <CopyButton value={() => winners.join('\n')} label="Copy" size="sm" toastTitle="Copied winners" toastDescription="Winner list copied to clipboard." />
                      <Button variant="outline" size="sm" onClick={handleExportWinners}>
                        <Download className="w-4 h-4 mr-2"/> Export CSV
                      </Button>
                      <ClearButton onClear={() => setWinners([])} hasContent={winners.length > 0} confirmTitle="Clear winner history?" confirmDescription="This removes the list of past winners. It can't be undone." />
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {winners.map((winner, index) => (
                      <Badge
                        key={index}
                        variant="secondary"
                        className="bg-primary/10 text-primary"
                      >
                        #{index + 1} {winner}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
        <ToolMethodology />
      </SidebarInset>
    </>
  );
}

