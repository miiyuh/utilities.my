import { MorseChips, MorseReference } from '@/components/morse-reference';
import { ClearButton } from '@/components/ui/clear-button';
import React, { useDeferredValue, useState, useRef, useEffect, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { Sidebar, SidebarInset } from "@/components/ui/sidebar";
import { SidebarContent } from "@/components/sidebar-content";
import { Play, Pause, Stop, SpeakerHigh, Lightning, Upload, Download, Eye, Translate, Code, Gear } from '@phosphor-icons/react';
import { PageHeader } from "@/components/page-header";
import { PageIntro } from '@/components/page-intro';

import { ToolMethodology } from '@/components/tool-methodology';
import { useFileIntake } from '@/hooks/use-file-intake';
import { toolAccepts } from '@/lib/tools';
// Morse code alphabet
const MORSE_CODE_MAP: { [key: string]: string } = {
  'A': '.-', 'B': '-...', 'C': '-.-.', 'D': '-..', 'E': '.', 'F': '..-.', 'G': '--.', 'H': '....',
  'I': '..', 'J': '.---', 'K': '-.-', 'L': '.-..', 'M': '--', 'N': '-.', 'O': '---', 'P': '.--.',
  'Q': '--.-', 'R': '.-.', 'S': '...', 'T': '-', 'U': '..-', 'V': '...-', 'W': '.--', 'X': '-..-',
  'Y': '-.--', 'Z': '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....',
  '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.',
  '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...', ';': '-.-.-.', '=': '-...-',
  '+': '.-.-.', '-': '-....-', '_': '..--.-', '"': '.-..-.', '$': '...-..-', '@': '.--.-.',
  ' ': '/'
};

const REVERSE_MORSE_CODE_MAP: { [key: string]: string } = {};
Object.keys(MORSE_CODE_MAP).forEach(key => {
  REVERSE_MORSE_CODE_MAP[MORSE_CODE_MAP[key]] = key;
});

// Morse code timing constants (in milliseconds)
const DOT_DURATION = 50;
const DASH_DURATION = DOT_DURATION * 3;
const SYMBOL_GAP = DOT_DURATION;
const LETTER_GAP = DOT_DURATION * 3;
const WORD_GAP = DOT_DURATION * 7;

// Convert text to Morse code
function textToMorse(text: string): string {
  return text
    .toUpperCase()
    .split('')
    .map(char => MORSE_CODE_MAP[char] || char)
    .join(' ');
}

// Convert Morse code to text
function morseToText(morse: string): string {
  return morse
    .split('  ') // Split by words (double space)
    .map(word =>
      word
        .split(' ') // Split by letters
        .map(letter => REVERSE_MORSE_CODE_MAP[letter] || letter)
        .join('')
    )
    .join(' ');
}

/** Playback is one of these, never two at once. */
type PlayStatus = 'stopped' | 'playing' | 'paused';

export default function MorseCodeGeneratorPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('text-to-morse');
  const [inputText, setInputText] = useState('');
  const [inputMorse, setInputMorse] = useState('');
  const [status, setStatusState] = useState<PlayStatus>('stopped');
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [visualEnabled, setVisualEnabled] = useState(true);
  const [volume, setVolume] = useState(0.5);
  const [pitch, setPitch] = useState(600);
  const [speed, setSpeed] = useState(1);
  const [visualActive, setVisualActive] = useState(false);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const playTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The timers that play each symbol outlive the render that started them, so
  // they read the status and the sound settings from refs.
  const statusRef = useRef<PlayStatus>('stopped');
  const settingsRef = useRef({ speed, audioEnabled, visualEnabled, pitch, volume });
  useEffect(() => {
    settingsRef.current = { speed, audioEnabled, visualEnabled, pitch, volume };
  });
  const visualRef = useRef<HTMLDivElement>(null);
  const pausedPositionRef = useRef(0);
  const morseSequenceRef = useRef<string>('');

  // Both outputs are a pure function of the input and the active tab, so they
  // are computed during render. They used to be state written from an effect,
  // which meant every keystroke rendered once with the stale output and again
  // with the new one.
  const outputMorse = useMemo(
    () => (activeTab === 'text-to-morse' && inputText ? textToMorse(inputText) : ''),
    [activeTab, inputText]
  );
  const outputText = useMemo(
    () => (activeTab === 'text-to-morse' || !inputMorse ? '' : morseToText(inputMorse)),
    [activeTab, inputMorse]
  );

  // Per-character pairs for the output chips (letter <-> code tooltips).
  // Deferred, so typing doesn't wait while a long message redraws its chips.
  const chipText = useDeferredValue(inputText);
  const chipMorse = useDeferredValue(inputMorse);
  const textPairs = useMemo<[string, string][]>(
    () => chipText.toUpperCase().split('').map((c) => (c === ' ' ? [' ', '/'] : [c, MORSE_CODE_MAP[c] ?? ''])),
    [chipText]
  );
  const morsePairs = useMemo<[string, string][]>(() => {
    const words = chipMorse.trim().split(/\s*\/\s*|\s{2,}/).filter(Boolean);
    return words.flatMap((word, wi) => {
      const letters = word.split(' ').filter(Boolean).map((code): [string, string] => [REVERSE_MORSE_CODE_MAP[code] ?? '?', code]);
      return wi < words.length - 1 ? [...letters, [' ', '/'] as [string, string]] : letters;
    });
  }, [chipMorse]);

  const handleReferencePick = (char: string, code: string) => {
    if (activeTab === 'text-to-morse') {
      setInputText((t) => t + char);
    } else {
      setInputMorse((m) => (m && !/\s$/.test(m) ? `${m} ` : m) + code);
    }
    // Only when nothing is playing or paused, so a paused message isn't lost.
    if (statusRef.current === 'stopped') playMorseSequence(code);
  };

  const setStatus = (next: PlayStatus) => {
    statusRef.current = next;
    setStatusState(next);
  };

  // Play audio beep
  const playBeep = (duration: number) => {
    if (!audioContextRef.current) {
      const audioContextConstructor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!audioContextConstructor) return;
      audioContextRef.current = new audioContextConstructor();
    }

    const audioContext = audioContextRef.current;
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.value = settingsRef.current.pitch;
    gainNode.gain.value = settingsRef.current.volume;

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration / 1000);

    oscillatorRef.current = oscillator;
  };

  // Visual signal
  const visualSignal = (duration: number) => {
    if (visualRef.current) {
      setVisualActive(true);
      setTimeout(() => {
        setVisualActive(false);
      }, duration);
    }
  };

  // Play a single Morse code symbol, with the settings as they are right now.
  const playSymbol = (symbol: string, callback: () => void) => {
    const now = settingsRef.current;
    const length = symbol === '.' ? DOT_DURATION / now.speed : symbol === '-' ? DASH_DURATION / now.speed : 0;
    if (length > 0) {
      if (now.audioEnabled) playBeep(length);
      if (now.visualEnabled) visualSignal(length);
    }
    playTimeoutRef.current = setTimeout(callback, length + SYMBOL_GAP / now.speed);
  };

  /** Stops the sound and light and the next scheduled symbol. */
  const silence = () => {
    if (playTimeoutRef.current) {
      clearTimeout(playTimeoutRef.current);
      playTimeoutRef.current = null;
    }
    if (oscillatorRef.current) {
      oscillatorRef.current.stop();
      oscillatorRef.current = null;
    }
    setVisualActive(false);
  };

  // Play entire Morse code sequence
  const playMorseSequence = (morse: string, startPosition: number = 0) => {
    if (!morse || statusRef.current === 'playing') return;

    // Kept for Resume, and to notice when the text changes while paused.
    morseSequenceRef.current = morse;
    setStatus('playing');

    const symbols = morse.replace(/\s+/g, ' ').split('');
    let i = startPosition;

    const playNext = () => {
      // Paused or stopped: this chain of timers ends here.
      if (statusRef.current !== 'playing') return;
      // Resume starts again from the symbol that was playing.
      pausedPositionRef.current = i;
      if (i >= symbols.length) {
        pausedPositionRef.current = 0;
        setStatus('stopped');
        return;
      }

      const symbol = symbols[i];
      i++;
      const rate = settingsRef.current.speed;
      if (symbol === ' ') {
        // Word gap
        playTimeoutRef.current = setTimeout(playNext, WORD_GAP / rate);
      } else if (symbol === '/') {
        // Letter gap
        playTimeoutRef.current = setTimeout(playNext, LETTER_GAP / rate);
      } else {
        // Dot or dash
        playSymbol(symbol, playNext);
      }
    };

    playNext();
  };

  // Pause playback
  const pausePlayback = () => {
    if (statusRef.current !== 'playing') return;
    setStatus('paused');
    silence();
  };

  // Resume playback
  const resumePlayback = () => {
    playMorseSequence(morseSequenceRef.current, pausedPositionRef.current);
  };

  const currentSequence = activeTab === 'text-to-morse' ? outputMorse : inputMorse;

  // Start, pause, or resume playback
  const togglePlayback = () => {
    if (status === 'playing') pausePlayback();
    // Resume only the message that was paused; if it was edited during playback, start the new one.
    else if (status === 'paused' && currentSequence === morseSequenceRef.current) resumePlayback();
    else {
      stopPlayback();
      playMorseSequence(currentSequence);
    }
  };

  // Stop playback
  const stopPlayback = () => {
    setStatus('stopped');
    silence();
    pausedPositionRef.current = 0;
  };

  // Changing the text (or the tab) while paused stops playback, so Resume
  // never plays a message that's no longer on screen.
  useEffect(() => {
    if (statusRef.current === 'paused' && currentSequence !== morseSequenceRef.current) stopPlayback();
    // Runs only when the text changes; stopPlayback works through refs and setters.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [currentSequence]);

  // Clear all fields
  const handleClear = () => {
    if (activeTab === 'text-to-morse') {
      setInputText('');
    } else {
      setInputMorse('');
    }
    stopPlayback();
  };

  // Stop any playback on unmount. Declared after stopPlayback so the cleanup
  // does not close over it while it is still being initialised.
  useEffect(() => () => stopPlayback(), []);

  // Import a text file. A file of dots and dashes opens in "Morse to text",
  // anything else in "Text to Morse", whichever tab it came from.
  const importFile = async (file: File) => {
    try {
      const text = (await file.text()).replace(/\r\n?/g, '\n');
      if (/^[.\-/\s]+$/.test(text) && /[.-]/.test(text)) {
        setActiveTab('morse-to-text');
        setInputMorse(text);
      } else {
        setActiveTab('text-to-morse');
        setInputText(text);
      }
      toast({ title: 'File imported successfully' });
    } catch {
      toast({ title: 'Import failed', description: 'Could not read the file.', variant: 'destructive' });
    }
  };

  // Choose a file, or receive one from another tool, with the same checks everywhere.
  const { open: chooseFile, inputProps: fileInputProps } = useFileIntake({
    accepts: toolAccepts('/morse-code-generator'),
    handoff: '/morse-code-generator',
    onFiles: (files, problems) => {
      if (files[0]) void importFile(files[0]);
      else if (problems[0]) toast({ title: "Couldn't open that file", description: problems[0], variant: 'destructive' });
    },
  });

  // Export output to file
  const handleExport = () => {
    const textToExport = activeTab === 'text-to-morse' ? outputMorse : outputText;
    if (!textToExport) {
      toast({ title: 'Nothing to export', description: 'Output is empty.', variant: 'destructive' });
      return;
    }
    
    const blob = new Blob([textToExport], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeTab === 'text-to-morse' ? 'morse-code.txt' : 'decoded-text.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast({ title: 'File exported' });
  };

  return (
    <>
      <Sidebar collapsible="icon" variant="inset" side="left">
        <SidebarContent />
      </Sidebar>
      <SidebarInset>
        <PageHeader icon={Lightning} title="Morse Code Generator" />
        <div className="flex flex-col p-4 lg:p-8">
          <div className="mx-auto w-full max-w-7xl space-y-8">
            {/* Big heading */}
            <PageIntro title="Morse Code Generator">Convert between text and Morse code, then hear it or watch it flash.</PageIntro>

            {/* Tabs for Text-to-Morse and Morse-to-Text */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="text-to-morse" className="flex items-center gap-2">
                  <Translate className="h-4 w-4" />
                  Text to Morse
                </TabsTrigger>
                <TabsTrigger value="morse-to-text" className="flex items-center gap-2">
                  <Code className="h-4 w-4" />
                  Morse to Text
                </TabsTrigger>
              </TabsList>
              
              {/* Text to Morse Tab */}
              <TabsContent value="text-to-morse" className="mt-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Input */}
                  <Card className="flex flex-col overflow-hidden">
                    <CardHeader>
                      <CardTitle>Input Text</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <Textarea 
                        placeholder="Enter text to convert to Morse code..." 
                        value={inputText} 
                        onChange={(e) => setInputText(e.target.value)} 
                        className="resize-none min-h-[200px]" 
                      />
                      <div className="flex flex-wrap gap-2">
                        <input {...fileInputProps} className="hidden" />
                        <Button 
                          variant="outline" 
                          onClick={chooseFile}
                        >
                          <Upload className="h-4 w-4 mr-2" /> Import
                        </Button>
                        <ClearButton onClear={handleClear} hasContent={Boolean(inputText)} size="default" confirmTitle="Clear the text?" />
                      </div>
                    </CardContent>
                  </Card>

                  {/* Output */}
                  <Card className="flex flex-col">
                    <CardHeader>
                      <CardTitle>Morse Code</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <MorseChips pairs={textPairs} show="code" placeholder="Morse code will appear here. Hover or tap a code to see its letter." />
                      <div className="flex flex-wrap gap-2">
                        <CopyButton value={() => outputMorse} label="Copy" disabled={!outputMorse} />
                        <Button onClick={handleExport} disabled={!outputMorse}>
                          <Download className="h-4 w-4 mr-2" /> Export
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>
              
              {/* Morse to Text Tab */}
              <TabsContent value="morse-to-text" className="mt-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Input */}
                  <Card className="flex flex-col overflow-hidden">
                    <CardHeader>
                      <CardTitle>Morse Code</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <Textarea 
                        placeholder="Enter Morse code to decode (use . for dots, - for dashes, spaces between letters, / between words)..." 
                        value={inputMorse} 
                        onChange={(e) => setInputMorse(e.target.value)} 
                        className="resize-none min-h-[200px] font-mono" 
                      />
                      <div className="flex flex-wrap gap-2">
                        <input {...fileInputProps} className="hidden" />
                        <Button 
                          variant="outline" 
                          onClick={chooseFile}
                        >
                          <Upload className="h-4 w-4 mr-2" /> Import
                        </Button>
                        <ClearButton onClear={handleClear} hasContent={Boolean(inputMorse)} size="default" confirmTitle="Clear the Morse code?" />
                      </div>
                    </CardContent>
                  </Card>

                  {/* Output */}
                  <Card className="flex flex-col">
                    <CardHeader>
                      <CardTitle>Decoded Text</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <MorseChips pairs={morsePairs} show="char" placeholder="Decoded text will appear here. Hover or tap a letter to see its code." />
                      <div className="flex flex-wrap gap-2">
                        <CopyButton value={() => outputText} label="Copy" disabled={!outputText} />
                        <Button onClick={handleExport} disabled={!outputText}>
                          <Download className="h-4 w-4 mr-2" /> Export
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>
            </Tabs>

            {/* Playback Controls */}
            <Card className="w-full">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Play className="h-5 w-5" />
                  Playback Controls
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Visual Signal Display */}
                <div className="flex flex-wrap gap-4">
                  <div className="flex gap-2">
                    <Button 
                      onClick={togglePlayback} 
                      disabled={activeTab === 'text-to-morse' ? !outputMorse : !inputMorse}
                      className="flex items-center gap-2"
                    >
                      {status === 'playing' ? (
                        <>
                          <Pause className="h-4 w-4" /> Pause
                        </>
                      ) : status === 'paused' ? (
                        <>
                          <Play className="h-4 w-4" /> Resume
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4" /> Play
                        </>
                      )}
                    </Button>
                    
                    <Button 
                      onClick={stopPlayback} 
                      disabled={status === 'stopped'}
                      variant="outline"
                      className="flex items-center gap-2"
                    >
                      <Stop className="h-4 w-4" /> Stop
                    </Button>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <SpeakerHigh className="h-4 w-4" />
                    <Label htmlFor="audio-toggle">Audio</Label>
                    <Switch
                      id="audio-toggle"
                      checked={audioEnabled}
                      onCheckedChange={setAudioEnabled}
                    />
                  </div>
                  

                  
                  <div className="flex items-center space-x-2">
                    <Eye className="h-4 w-4" />
                    <Label htmlFor="visual-toggle">Visual</Label>
                    <Switch
                      id="visual-toggle"
                      checked={visualEnabled}
                      onCheckedChange={setVisualEnabled}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Volume Control */}
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <Label htmlFor="volume" id="volume-label" className="flex items-center gap-2">
                        <SpeakerHigh className="h-4 w-4" /> Volume
                      </Label>
                      <span className="text-sm text-muted-foreground">{Math.round(volume * 100)}%</span>
                    </div>
                    <Slider
                      id="volume" aria-labelledby="volume-label"
                      min={0}
                      max={1}
                      step={0.01}
                      value={[volume]}
                      onValueChange={([value]) => setVolume(value)}
                      disabled={!audioEnabled}
                    />
                  </div>

                  {/* Pitch Control */}
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <Label htmlFor="pitch" id="pitch-label" className="flex items-center gap-2">
                        <Lightning className="h-4 w-4" /> Pitch
                      </Label>
                      <span className="text-sm text-muted-foreground">{pitch}Hz</span>
                    </div>
                    <Slider
                      id="pitch" aria-labelledby="pitch-label"
                      min={200}
                      max={2000}
                      step={50}
                      value={[pitch]}
                      onValueChange={([value]) => setPitch(value)}
                      disabled={!audioEnabled}
                    />
                  </div>

                  {/* Speed Control */}
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <Label htmlFor="speed" id="speed-label" className="flex items-center gap-2">
                        <Play className="h-4 w-4" /> Speed
                      </Label>
                      <span className="text-sm text-muted-foreground">{speed.toFixed(1)}x</span>
                    </div>
                    <Slider
                      id="speed" aria-labelledby="speed-label"
                      min={0.5}
                      max={3}
                      step={0.1}
                      value={[speed]}
                      onValueChange={([value]) => setSpeed(value)}
                    />
                  </div>
                </div>
                {visualEnabled && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      <Eye className="h-4 w-4" />
                      <Label>Visual Signal</Label>
                    </div>
                    {/* A signal lamp: dark when off, lit in the site's green when on. Real
                        signal lamps are usually white; Morse has no colour standard. */}
                    <div
                      ref={visualRef}
                      className="flex h-24 w-full items-center justify-center gap-4 rounded-md border border-border bg-muted/40"
                      aria-hidden
                    >
                      <span
                        className={`size-14 rounded-full border-2 transition-[background-color,border-color,box-shadow] duration-micro ${
                          visualActive
                            ? 'border-primary bg-primary shadow-[0_0_28px_6px_var(--primary)]'
                            : 'border-border bg-background'
                        }`}
                      />
                      {!visualActive && <span className="text-sm text-muted-foreground">Lights up with each dot and dash</span>}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Morse alphabet reference */}
            <Card className="w-full">
              <CardHeader>
                <CardTitle>Morse alphabet</CardTitle>
                <p className="text-sm text-muted-foreground">Click any character to hear it and add it to your input.</p>
              </CardHeader>
              <CardContent>
                <MorseReference map={MORSE_CODE_MAP} onPick={handleReferencePick} />
              </CardContent>
            </Card>

            {/* Instructions */}
            <Card className="w-full">
              <CardHeader>
                <CardTitle>How to Use</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-sm text-muted-foreground flex items-start gap-2">
                  <Translate className="h-4 w-4 mt-0.5 flex-shrink-0" />
                  <span><strong>Text to Morse:</strong> Enter text in the input field and see the Morse code translation. Use the Play button to hear/feel/see the Morse code.</span>
                </p>
                <p className="text-sm text-muted-foreground flex items-start gap-2">
                  <Code className="h-4 w-4 mt-0.5 flex-shrink-0" />
                  <span><strong>Morse to Text:</strong> Enter Morse code using dots (.) and dashes (-). Separate letters with spaces and words with / or double spaces.</span>
                </p>
                <p className="text-sm text-muted-foreground flex items-start gap-2">
                  <Gear className="h-4 w-4 mt-0.5 flex-shrink-0" />
                  <span><strong>Controls:</strong> Adjust the volume, pitch and speed of playback, and turn the sound or the flashing light on or off.</span>
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
        <ToolMethodology />
      </SidebarInset>
    </>
  );
}
