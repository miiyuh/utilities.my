import Color from 'color';
import { Eye } from '@phosphor-icons/react';
import { useCallback, useEffect, useId, useRef, useState, type ButtonHTMLAttributes } from 'react';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';
import { Hint } from '@/components/ui/tooltip';

export type ColorPickerProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onChange'
> & {
  /** Hex color value (e.g., "#FF0000") */
  value?: string;
  /** Initial hex color if value is not controlled */
  defaultValue?: string;
  /** Called with hex color string when color changes */
  onChange?: (hex: string) => void;
  /** Show alpha/opacity slider */
  showAlpha?: boolean;
};

/** HSV to RGB conversion */
function hsvToRgb(
  h: number,
  s: number,
  v: number
): [number, number, number] {
  s /= 100;
  v /= 100;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;

  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

/** RGB to HSV conversion */
function rgbToHsv(
  r: number,
  g: number,
  b: number
): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;

  if (d !== 0) {
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        break;
      case g:
        h = ((b - r) / d + 2) * 60;
        break;
      case b:
        h = ((r - g) / d + 4) * 60;
        break;
    }
  }

  return [h, s * 100, v * 100];
}

/** Draw the saturation-value gradient canvas */
function drawGradient(
  canvas: HTMLCanvasElement,
  hue: number
): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const { width, height } = canvas;
  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sat = (x / width) * 100;
      const val = 100 - (y / height) * 100;
      const [r, g, b] = hsvToRgb(hue, sat, val);
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Integrated color picker component with swatch button and popover controls.
 */
export function ColorPicker({
  value,
  defaultValue = '#000000',
  onChange,
  showAlpha = false,
  className,
  ...props
}: ColorPickerProps) {
  const fieldId = useId();
  const [open, setOpen] = useState(false);
  const [hue, setHue] = useState(0);
  const [sat, setSat] = useState(100);
  const [val, setVal] = useState(100);
  const [alpha, setAlpha] = useState(100);
  const [hexInput, setHexInput] = useState(defaultValue);
  const [canvasReady, setCanvasReady] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleCanvasRef = useCallback((node: HTMLCanvasElement | null) => {
    canvasRef.current = node;
    setCanvasReady(Boolean(node));
  }, []);
  /** The last colour sent to the parent, so the same one coming back isn't read as a new value. */
  const sent = useRef<string | null>(null);

  /** Shows a colour in the controls. */
  const show = useCallback((hex: string) => {
    try {
      const c = Color(hex);
      const [r, g, b] = c.rgb().array();
      const [h, s, v] = rgbToHsv(r, g, b);
      setHue(h);
      setSat(s);
      setVal(v);
      setAlpha(Math.round(c.alpha() * 100));
      setHexInput(c.hex());
    } catch {
      // Invalid color
    }
  }, []);

  // Follow the value, except the one just picked here: black, white and greys
  // have no hue of their own, so reading them back would reset it.
  useEffect(() => {
    if (value && value.toUpperCase() === sent.current) return;
    sent.current = null;
    show(value || defaultValue);
  }, [value, defaultValue, show]);

  /** A change made here: updates the controls and tells the parent. */
  const pick = (next: { hue?: number; sat?: number; val?: number; alpha?: number }) => {
    const c = { hue, sat, val, alpha, ...next };
    setHue(c.hue);
    setSat(c.sat);
    setVal(c.val);
    setAlpha(c.alpha);
    const [r, g, b] = hsvToRgb(c.hue, c.sat, c.val);
    const hex = Color.rgb(r, g, b).alpha(c.alpha / 100).hex();
    setHexInput(hex);
    sent.current = hex.toUpperCase();
    onChange?.(hex);
  };

  const pickHex = (hex: string) => {
    show(hex);
    sent.current = hex.toUpperCase();
    onChange?.(hex.toUpperCase());
  };

  // Draw canvas when popover opens or hue changes
  useEffect(() => {
    if (!open || !canvasReady || !canvasRef.current) return;
    const id = requestAnimationFrame(() => {
      if (canvasRef.current) {
        drawGradient(canvasRef.current, hue);
      }
    });
    return () => cancelAnimationFrame(id);
  }, [open, hue, canvasReady]);

  // Handle click/drag on SV canvas
  const handleCanvasInteraction = (
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    pick({ sat: x * 100, val: 100 - y * 100 });
  };

  const handleEyeDropper = async () => {
    try {
      // @ts-expect-error - EyeDropper API is experimental
      const eyeDropper = new EyeDropper();
      const result = await eyeDropper.open();
      pickHex(result.sRGBHex);
    } catch {
      // Not available or cancelled
    }
  };

  const handleHexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setHexInput(v);
    if (/^#[0-9A-Fa-f]{6}$/.test(v)) {
      pickHex(v);
    }
  };

  // Current color for display
  const [r, g, b] = hsvToRgb(hue, sat, val);
  const currentColor = Color.rgb(r, g, b).alpha(alpha / 100).hexa();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Hint label={hexInput}>
            {/* A real button so the swatch is reachable and operable by keyboard. */}
            <button
              type="button"
              aria-label={`Choose a colour (current ${hexInput})`}
              className={cn(
                'h-10 w-10 shrink-0 rounded-full border border-border/70 shadow-sm cursor-pointer transition-colors duration-quick outline-none hover:border-primary/70 focus-visible:ring-3 focus-visible:ring-ring/50',
                className
              )}
              style={{ backgroundColor: currentColor }}
              {...(props as React.ButtonHTMLAttributes<HTMLButtonElement>)}
            />
          </Hint>
        }
      />
      <PopoverContent className="w-72 p-4" align="start">
        <div className="space-y-4">
          {/* SV Canvas */}
          <div>
            <span id={`${fieldId}-sv`} className="mb-2 block text-sm font-medium">
              Colour
            </span>
            <div className="relative">
            <canvas
              ref={handleCanvasRef}
              aria-labelledby={`${fieldId}-sv`}
              // A 2D area is not an <input type="range">, but the slider role is
              // what exposes the live saturation/value readout to assistive tech.
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
              role="slider"
              tabIndex={0}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(sat)}
              aria-valuetext={`Saturation ${Math.round(sat)}%, value ${Math.round(val)}%`}
              onKeyDown={(e) => {
                const step = e.shiftKey ? 10 : 1;
                let nextSat = sat;
                let nextVal = val;
                switch (e.key) {
                  case 'ArrowRight':
                    nextSat = Math.min(100, sat + step);
                    break;
                  case 'ArrowLeft':
                    nextSat = Math.max(0, sat - step);
                    break;
                  case 'ArrowUp':
                    nextVal = Math.min(100, val + step);
                    break;
                  case 'ArrowDown':
                    nextVal = Math.max(0, val - step);
                    break;
                  case 'Home':
                    nextSat = 0;
                    break;
                  case 'End':
                    nextSat = 100;
                    break;
                  default:
                    return;
                }
                e.preventDefault();
                pick({ sat: nextSat, val: nextVal });
              }}
              width={240}
              height={140}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                handleCanvasInteraction(e);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) handleCanvasInteraction(e);
              }}
              className="w-full cursor-crosshair rounded border border-border focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              style={{ aspectRatio: '240 / 140', touchAction: 'none' }}
            />
            {/* Where the picked colour sits, filled with that colour. */}
            <span
              aria-hidden
              className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
              style={{ left: `${sat}%`, top: `${100 - val}%`, background: currentColor }}
            />
            </div>
          </div>

          {/* Hue Slider */}
          <div>
            <span className="mb-2 block text-sm font-medium">Hue</span>
            <Slider
              aria-label="Hue"
              value={[hue]}
              onValueChange={([v]) => pick({ hue: v })}
              max={360}
              step={1}
              className="w-full"
              style={{
                background: `linear-gradient(to right, 
                  hsl(0, 100%, 50%), 
                  hsl(60, 100%, 50%), 
                  hsl(120, 100%, 50%), 
                  hsl(180, 100%, 50%), 
                  hsl(240, 100%, 50%), 
                  hsl(300, 100%, 50%), 
                  hsl(360, 100%, 50%))`,
                borderRadius: '4px',
              }}
            />
          </div>

          {/* Alpha Slider */}
          {showAlpha && (
            <div>
              <span className="mb-2 block text-sm font-medium">
                Opacity ({alpha}%)
              </span>
              <Slider
                aria-label="Opacity"
                value={[alpha]}
                onValueChange={([v]) => pick({ alpha: v })}
                max={100}
                step={1}
                className="w-full"
              />
            </div>
          )}

          {/* Hex Input + Buttons */}
          <div className="flex gap-2">
            <Input
              type="text"
              value={hexInput}
              onChange={handleHexChange}
              placeholder="#000000"
              className="h-9 flex-1 font-mono text-sm"
            />
            <CopyButton
              value={() => hexInput}
              label=""
              size="sm"
              className="h-9 w-9 p-0"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={handleEyeDropper}
              className="h-9 w-9 p-0"
              type="button"
              title="Pick color from screen"
            >
              <Eye size={16} />
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
