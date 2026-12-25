import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ArrowSquareOut, Translate } from '@phosphor-icons/react';
// ڽ looks like پ at the start and in the middle of a word in this font. That's correct, not a bug: Unicode
// specifies dots below in those positions, to keep it distinct from ث (Core Spec, chapter 9).
import '@fontsource-variable/noto-naskh-arabic/index.css';
import { Sidebar, SidebarInset } from '@/components/ui/sidebar';
import { SidebarContent } from '@/components/sidebar-content';
import { PageHeader } from '@/components/page-header';
import { PageIntro } from '@/components/page-intro';
import { ToolMethodology } from '@/components/tool-methodology';
import { StickyColumn } from '@/components/sticky-column';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ClearButton } from '@/components/ui/clear-button';
import { CopyButton } from '@/components/ui/copy-button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { chosenSpelling, convertToJawi, jawiTokensToText, parseJawiDictionary, type JawiDictionary, type JawiOrigin, type JawiWord } from '@/lib/jawi';
import { cn } from '@/lib/utils';

const EXAMPLE = 'Selamat pagi, apa khabar? Saya suka belajar tulisan Jawi kerana tulisan ini indah.';

let dictionaryRequest: Promise<JawiDictionary> | null = null;
function loadDictionary(): Promise<JawiDictionary> {
  dictionaryRequest ??= fetch('/data/rumi-jawi.txt')
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.text();
    })
    .then(parseJawiDictionary)
    .catch((e: unknown) => {
      dictionaryRequest = null; // so Try again really tries again
      throw e;
    });
  return dictionaryRequest;
}

/** Underlines say how far to trust a word. Colour is never the only signal: each style differs too. */
const WORD_STYLE = {
  ambiguous: 'decoration-primary decoration-dotted',
  derived: 'decoration-muted-foreground/70 decoration-dotted',
  spelled: 'bg-warning/15 decoration-warning decoration-dashed',
  kept: 'decoration-muted-foreground/70 decoration-dashed',
  chosen: 'decoration-primary decoration-solid',
};

function wordStyle(word: JawiWord, chosen: boolean): string | null {
  if (chosen) return WORD_STYLE.chosen;
  if (word.options.length > 1) return WORD_STYLE.ambiguous;
  return word.origin === 'dictionary' ? null : WORD_STYLE[word.origin];
}

const EXPLANATION: Record<Exclude<JawiOrigin, 'dictionary'>, string> = {
  derived: 'Not listed as a whole word, so this is put together from dictionary words and affixes using the regular spelling rules.',
  spelled: 'Not in the dictionary, so this is a best guess from the spelling rules. Names and loanwords are often spelled differently.',
  kept: 'Not in the dictionary, so it stays in Rumi.',
};

function Word({ word, choice, onChoose }: { word: JawiWord; choice?: string; onChoose: (key: string, spelling: string) => void }) {
  const current = choice ?? word.options[0];
  const style = wordStyle(word, choice !== undefined);
  if (!style) return <span>{current}</span>;

  const ambiguous = word.options.length > 1;
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`${word.text}, written ${current}. ${ambiguous ? 'Other spellings available.' : 'Check this word.'}`}
        className={cn(
          'cursor-pointer rounded-sm underline decoration-2 underline-offset-[0.35em] transition-colors duration-quick hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          style
        )}
      >
        {current}
      </PopoverTrigger>
      <PopoverContent className="gap-3" dir="ltr" lang="en">
        <p className="font-medium">{word.text}</p>
        {ambiguous ? (
          <>
            <p className="text-xs text-muted-foreground">This has more than one spelling, often because it can mean different things. Pick the one you mean. It applies wherever this word appears.</p>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="sr-only">Spellings of {word.text}</legend>
              {word.options.map((option) => (
                <Button
                  key={option}
                  variant={option === current ? 'default' : 'outline'}
                  aria-pressed={option === current}
                  onClick={() => onChoose(word.key, option)}
                  className="h-auto justify-center py-1.5 font-jawi text-xl"
                  dir="rtl"
                  lang="ms-Arab"
                >
                  {option}
                </Button>
              ))}
            </fieldset>
          </>
        ) : (
          word.origin !== 'dictionary' && <p className="text-xs text-muted-foreground">{EXPLANATION[word.origin]}</p>
        )}
        {/* Links to the front page, not to the word: a search link would send what was typed to DBP. */}
        <a
          href="https://prpm.dbp.gov.my"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs underline decoration-border underline-offset-2 transition-colors duration-quick hover:decoration-foreground"
        >
          Open the DBP dictionary to check it
          <ArrowSquareOut className="h-3 w-3 shrink-0" />
        </a>
      </PopoverContent>
    </Popover>
  );
}

function LegendItem({ className, children }: { className: string; children: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden="true" className={cn('rounded-sm px-1 underline decoration-2 underline-offset-2', className)}>abc</span>
      {children}
    </li>
  );
}

export default function JawiTranslatorPage() {
  const [text, setText] = useState('');
  const [keepUnknown, setKeepUnknown] = useState(false);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [dict, setDict] = useState<JawiDictionary | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    loadDictionary().then(setDict, () => setLoadFailed(true));
  }, []);

  const retryLoad = () => {
    setLoadFailed(false);
    loadDictionary().then(setDict, () => setLoadFailed(true));
  };

  const isEmpty = text.trim() === '';
  // Long text shouldn't make typing lag behind the conversion.
  const source = useDeferredValue(isEmpty ? EXAMPLE : text);
  const tokens = useMemo(() => (dict ? convertToJawi(source, dict, { keepUnknown }) : []), [source, dict, keepUnknown]);
  const words = tokens.filter((t): t is JawiWord => t.kind === 'word');
  const toCheck = words.filter((w) => w.origin === 'spelled').length;
  const kept = words.filter((w) => w.origin === 'kept').length;
  const wordSummary = [
    `${words.length.toLocaleString()} ${words.length === 1 ? 'word' : 'words'}`,
    toCheck > 0 && `${toCheck.toLocaleString()} to check`,
    kept > 0 && `${kept.toLocaleString()} left in Rumi`,
    toCheck + kept === 0 && 'all known',
  ].filter(Boolean).join(', ');

  const present = new Set(words.map((w) => w.origin));
  const hasAmbiguous = words.some((w) => w.options.length > 1);
  const hasChosen = words.some((w) => chosenSpelling(choices, w.key) !== undefined);

  return (
    <>
      <Sidebar collapsible="icon" variant="inset" side="left">
        <SidebarContent />
      </Sidebar>
      <SidebarInset>
        <PageHeader icon={Translate} title="Jawi Translator" />
        <div className="flex flex-col p-4 lg:p-8">
          <div className="mx-auto w-full max-w-7xl space-y-8">
            <PageIntro title="Jawi Translator">Type Malay in Rumi and get it in Jawi, using each word’s dictionary spelling rather than swapping letters. Words worth checking are marked. It reads Malay only, so English stays untranslated.</PageIntro>

            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2 lg:items-start">
              <StickyColumn>
                <Card className="minimal-card">
                  <CardHeader className="flex flex-row items-center justify-between gap-2">
                    <CardTitle className="font-headline text-lg">Rumi</CardTitle>
                    <ClearButton
                      onClear={() => {
                        setText('');
                        setChoices({});
                      }}
                      hasContent={!isEmpty}
                      confirmTitle="Clear your text?"
                      confirmDescription="This removes your text and any spellings you picked. It can't be undone."
                      confirmLabel="Clear text"
                    />
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <Label htmlFor="jawi-input" className="sr-only">Malay text in Rumi</Label>
                      <Textarea
                        id="jawi-input"
                        lang="ms"
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder={`e.g. ${EXAMPLE}`}
                        className="min-h-[200px] resize-y text-base"
                      />
                    </div>
                    <div className="flex items-start gap-3">
                      <Switch
                        id="jawi-keep-unknown"
                        checked={keepUnknown}
                        onCheckedChange={setKeepUnknown}
                        className="mt-0.5"
                        aria-describedby="jawi-keep-unknown-hint"
                      />
                      <div>
                        <Label htmlFor="jawi-keep-unknown" className="cursor-pointer font-normal">Keep unknown words in Rumi</Label>
                        <p id="jawi-keep-unknown-hint" className="text-xs text-muted-foreground">For English, brands and names, instead of a best-guess spelling.</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </StickyColumn>

              <Card className="minimal-card">
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle className="font-headline text-lg">Jawi</CardTitle>
                    <p className="text-sm text-muted-foreground" aria-live="polite">
                      {isEmpty
                        ? 'Showing an example. Your text replaces it as you type.'
                        : dict && wordSummary}
                    </p>
                  </div>
                  <CopyButton
                    value={() => jawiTokensToText(tokens, choices)}
                    toastTitle="Copied"
                    toastDescription="Jawi text copied to the clipboard."
                    disabled={isEmpty || !dict}
                  />
                </CardHeader>
                <CardContent className="space-y-4">
                  {loadFailed ? (
                    <Alert variant="destructive">
                      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                        The dictionary didn’t load. Check your connection and try again.
                        <Button variant="outline" size="sm" onClick={retryLoad}>Try again</Button>
                      </AlertDescription>
                    </Alert>
                  ) : !dict ? (
                    <output className="block space-y-3" aria-label="Loading the dictionary">
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-8 w-4/5" />
                      <Skeleton className="h-8 w-3/5" />
                    </output>
                  ) : (
                    <>
                      <p
                        dir="rtl"
                        lang="ms-Arab"
                        className={cn('min-h-[8rem] font-jawi text-2xl leading-[2.1] break-words whitespace-pre-wrap sm:text-[1.75rem]', isEmpty && 'text-muted-foreground')}
                      >
                        {tokens.map((token, i) =>
                          token.kind === 'text' ? (
                            token.text
                          ) : (
                            <Word
                              key={i}
                              word={token}
                              choice={chosenSpelling(choices, token.key)}
                              onChoose={(key, spelling) => setChoices((prev) => ({ ...prev, [key]: spelling }))}
                            />
                          )
                        )}
                      </p>
                      {(hasAmbiguous || hasChosen || present.has('derived') || present.has('spelled') || present.has('kept')) && (
                        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
                          {hasAmbiguous && <LegendItem className={WORD_STYLE.ambiguous}>Other spellings</LegendItem>}
                          {hasChosen && <LegendItem className={WORD_STYLE.chosen}>Your pick</LegendItem>}
                          {present.has('derived') && <LegendItem className={WORD_STYLE.derived}>Built from parts</LegendItem>}
                          {present.has('spelled') && <LegendItem className={WORD_STYLE.spelled}>Best guess</LegendItem>}
                          {present.has('kept') && <LegendItem className={WORD_STYLE.kept}>Left in Rumi</LegendItem>}
                          <li>Select a marked word for details.</li>
                        </ul>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            </div>

            <p className="text-xs text-muted-foreground">
              Spellings come from the{' '}
              <a href="https://github.com/goodmami/rumi-jawi" target="_blank" rel="noopener noreferrer" className="underline decoration-border underline-offset-2 transition-colors duration-quick hover:decoration-foreground">Rumi-Jawi word list</a>
              {' '}by Mohd Zamri Murah, Michael Wayne Goodman and Faizah Binte Zakaria, with corrections made for this tool.
            </p>
          </div>
        </div>
        <ToolMethodology />
      </SidebarInset>
    </>
  );
}
