import JsBarcode from 'jsbarcode';
import { useLayoutEffect, useRef } from 'react';

/**
 * A real, scannable Code 128 barcode (13 Dec), drawn as SVG so it prints sharp: black bars on
 * white with quiet zones on both sides. `value` is the document's stored barcode value; it is
 * also printed under the bars so staff can type it if a scanner fails.
 */
export function Barcode({
  value,
  moduleWidth = 2,
  height = 44,
  testId,
}: {
  value: string;
  /** Width of the narrowest bar in CSS pixels (2 px is about 0.53 mm on paper; whole pixels keep the bars crisp on screen). */
  moduleWidth?: number;
  height?: number;
  testId?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    JsBarcode(ref.current, value, {
      format: 'CODE128',
      width: moduleWidth,
      height,
      margin: 12,
      background: '#ffffff',
      lineColor: '#000000',
      // The text is drawn below in HTML, which also avoids canvas text measuring.
      displayValue: false,
    });
  }, [value, moduleWidth, height]);
  return (
    <span className="inline-flex flex-col items-center bg-white" data-testid={testId}>
      <svg
        ref={ref}
        role="img"
        aria-label={value}
        data-barcode={value}
        className="barcode block max-w-full"
      />
      <span className="font-mono text-[10px] tracking-wider" dir="ltr">
        {value}
      </span>
    </span>
  );
}
