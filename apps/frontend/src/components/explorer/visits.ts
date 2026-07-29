// Only remember same-tab navigation. A copied link has no synthetic back stack.
type Visit = { origin: string; destination: string; scroll: number };
const visits: Visit[] = [];
export function remember(event: MouseEvent) {
  if (
    event.button !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  const anchor = (event.target as Element).closest("a");
  if (
    !anchor ||
    anchor.target ||
    anchor.download ||
    anchor.origin !== location.origin ||
    anchor.pathname === location.pathname
  )
    return;
  visits.push({
    origin: location.href,
    destination: anchor.href,
    scroll: window.scrollY,
  });
  if (visits.length > 40) visits.shift();
}
export function hasOrigin() {
  return visits.at(-1)?.destination === location.href;
}
export function restore() {
  const last = visits.at(-1);
  let frame = 0;
  if (last?.origin === location.href) {
    visits.pop();
    if (/^#(input|output)-[0-9]+$/.test(location.hash)) return () => {};
    let attempts = 0;
    const focus = () => {
      const target = Array.from(document.links).find(
        (a) => a.href === last.destination,
      );
      if (!target && attempts++ < 15) {
        frame = requestAnimationFrame(focus);
        return;
      }
      target?.focus({ preventScroll: true });
      window.scrollTo({ top: last.scroll, behavior: "instant" });
    };
    frame = requestAnimationFrame(focus);
  }
  return () => cancelAnimationFrame(frame);
}
