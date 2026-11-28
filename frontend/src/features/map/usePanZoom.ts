import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";

interface View {
  x: number;
  y: number;
  w: number;
}

const DRAG_THRESHOLD_PX = 5;

/** Pan and zoom an SVG by changing its viewBox. Supports mouse, wheel and pinch. */
export function usePanZoom(width: number, height: number) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, w: width });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const travelled = useRef(0);
  const viewHeight = view.w * (height / width);

  const zoomAround = useCallback(
    (factor: number, centre?: { x: number; y: number }) => {
      setView((v) => {
        const w = Math.min(width * 1.5, Math.max(width / 12, v.w / factor));
        const scale = w / v.w;
        const c = centre ?? { x: v.x + v.w / 2, y: v.y + (v.w * height) / width / 2 };
        return { w, x: c.x - (c.x - v.x) * scale, y: c.y - (c.y - v.y) * scale };
      });
    },
    [width, height],
  );

  const toSvg = useCallback((clientX: number, clientY: number) => {
    const matrix = svgRef.current?.getScreenCTM();
    if (!matrix) return undefined;
    const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: point.y };
  }, []);

  // React's wheel listener is passive, so preventDefault needs a native one.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomAround(Math.exp(-event.deltaY * 0.0015), toSvg(event.clientX, event.clientY));
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [zoomAround, toSvg]);

  const release = (event: PointerEvent) => {
    pointers.current.delete(event.pointerId);
  };

  const handlers = {
    onPointerDown(event: PointerEvent) {
      if (pointers.current.size === 0) travelled.current = 0;
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    },
    onPointerMove(event: PointerEvent) {
      const previous = pointers.current.get(event.pointerId);
      const svg = svgRef.current;
      if (!previous || !svg) return;
      const current = { x: event.clientX, y: event.clientY };
      const dx = current.x - previous.x;
      const dy = current.y - previous.y;

      if (pointers.current.size === 2) {
        const [other] = [...pointers.current]
          .filter(([id]) => id !== event.pointerId)
          .map(([, point]) => point);
        const before = Math.hypot(previous.x - other.x, previous.y - other.y);
        const after = Math.hypot(current.x - other.x, current.y - other.y);
        travelled.current += DRAG_THRESHOLD_PX + 1;
        if (before > 0 && after > 0) {
          zoomAround(
            after / before,
            toSvg((current.x + other.x) / 2, (current.y + other.y) / 2),
          );
        }
      } else {
        travelled.current += Math.hypot(dx, dy);
        // Capture only once it is a drag; capturing earlier would swallow room clicks.
        if (travelled.current > DRAG_THRESHOLD_PX) svg.setPointerCapture(event.pointerId);
        const rect = svg.getBoundingClientRect();
        const scale = Math.max(view.w / rect.width, viewHeight / rect.height);
        setView((v) => ({ ...v, x: v.x - dx * scale, y: v.y - dy * scale }));
      }
      pointers.current.set(event.pointerId, current);
    },
    onPointerUp: release,
    onPointerCancel: release,
    onPointerLeave: release,
    onClickCapture(event: MouseEvent) {
      if (travelled.current > DRAG_THRESHOLD_PX) event.stopPropagation();
    },
  };

  return {
    svgRef,
    handlers,
    viewBox: `${view.x} ${view.y} ${view.w} ${viewHeight}`,
    viewWidth: view.w,
    zoomIn: () => zoomAround(1.4),
    zoomOut: () => zoomAround(1 / 1.4),
    reset: () => setView({ x: 0, y: 0, w: width }),
  };
}
