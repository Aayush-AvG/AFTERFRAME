/**
 * Small, hover-triggered text sheen adapted as a lightweight React Bits-style
 * interaction. The effect intentionally does not run continuously.
 * Reference: https://reactbits.dev/text-animations/shiny-text
 */
export default function ShinyText({ children, className = "" }) {
  return <span className={`rb-shiny-text ${className}`.trim()}>{children}</span>;
}
