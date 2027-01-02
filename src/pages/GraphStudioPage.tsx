import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { usePageMeta } from '../hooks/usePageMeta';
import { WebGL3DRenderer } from '../utils/webgl3d';
import {
  createObject,
  initialProject,
  isValidSliderName,
  kinds,
  normalizeProjectJson,
  objectLimit,
  readProject,
  slider,
  storageKey,
  templates,
  view,
  type GraphObject,
  type Project,
  type Scene,
  type Kind,
} from '../utils/graphProject';
import AxisSettings from '../components/AxisSettings';
import LabelEditor from '../components/LabelEditor';
import { GraphSettings, ObjectStyle } from '../components/GraphSettings';
import { draw } from '../utils/graphDrawing';
import { GeometryToolForm } from '../components/GeometryToolForm';
import { dependencies, readDefinition, resolveGeometry, type Definition } from '../utils/geometryScene';
import { accepts, closest, constraintResiduals, pathParameter, tools } from '../utils/geometryTools';
import { isLinear, type Point2 } from '../utils/geometryPrimitives';
import { solveGeometryConstraints } from '../utils/geometryConstraints';
import { isIntersectable, resolveLinearCoords } from '../utils/graphIntersections';
import { createVirtualAxis, solveBoundedRegion, type ClipShape, type SolvedRegion } from '../utils/graphRegions';
import { download, exportGraph } from '../utils/graphExport';
import { getUserRequestCount, isSupabaseConfigured, supabase } from '../utils/supabase';
import { DailyLimitError, GENERIC_AI_ERROR, requestAiGraphFix } from '../utils/aiFix';
import { AiAuthModal, AiPricingModal, FREE_DAILY_LIMIT } from '../components/AiModals';
import { FeedbackModal } from '../components/FeedbackModal';
import { shouldTriggerFeedback } from '../utils/feedbackPrompt';
import { CustomSelect } from '../components/CustomSelect';
import { ToolIcon } from '../components/ToolIcon';
import { TOOL_CATEGORIES_3D, TOOLS_3D, type Tool3D } from '../utils/tools3d';
import { MathKeyboard, type GraphPreset } from '../components/MathKeyboard';
import { DynamicsPanel } from '../components/DynamicsPanel';
import { DynamicsViewport } from '../components/DynamicsViewport';
import { useDynamicalSystems } from '../hooks/useDynamicalSystems';
import {
  Activity,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Blend,
  Copy,
  Download,
  Eye,
  FunctionSquare,
  GitBranch,
  Grid,
  Keyboard,
  LogOut,
  Maximize2,
  Minus,
  Orbit,
  Palette,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Target,
  Trash2,
  Wind,
} from 'lucide-react';
import './WorksheetExportPage.css';
import './GraphStudioPage.css';

function GearIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d="M10 2h4l.6 2.7 2 .9 2.4-1.4 2.8 3-1.5 2.4.8 2 2 .4v3l-2.7.6-.9 1.8 1.1 2-2.8 2.5-2.3-1.4-2 .6-.6 2.3H9.5L9 20.8l-2-.9-2.1 1.2-2.5-2.8 1.3-2.2-.7-2L1 13.6V10l2.6-.5.8-2-1.2-2 2.7-2.6L8 4.3l1.6-.5Z"
        transform="translate(1.2 1.2) scale(.9)"
      />
      <circle cx="12" cy="12" r="3.4" />
    </svg>
  );
}

function load() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) return readProject(saved);
  } catch {
    /* An unreadable draft should not prevent opening the editor. */
  }
  return initialProject();
}
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const round = (x: number) => Number(x.toFixed(5));
const toolCategories = [...new Set(Object.values(tools).map((t) => t.category))];
function dependentIds(root: string, objects: GraphObject[]) {
  const ids = new Set([root]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const object of objects) {
      if (!ids.has(object.id) && dependencies(object, objects).some((id) => ids.has(id))) {
        ids.add(object.id);
        changed = true;
      }
    }
  }
  return ids;
}
function definitionFor(object?: GraphObject) {
  try { return object?.kind === 'Construction' ? readDefinition(object.formula) : undefined; }
  catch { return undefined; }
}

export default function GraphStudioPage() {
  usePageMeta({
    title: 'Online Graph Plotter — 2D & 3D Graph Studio | QTI Elite',
    description:
      'Free online graph plot and 2D/3D graphing studio. Plot explicit & implicit equations, shaded regions, geometry constructions, sliders, and export SVG or PNG.',
    keywords:
      'graph plot, online graph plotter, 2D 3D graphing calculator, implicit function plotter, shaded region area calculator, geometry construction tool, export graph SVG PNG, QTI Elite',
    canonicalUrl: 'https://qti-player-phi.vercel.app/tools/graph-studio',
  });
  const [project, setProject] = useState(load);
  const mode = project.mode;
  const scene = project[mode];
  const { objects, sliders, view: v } = scene;
  const [selected, select] = useState('');
  const [selection, selectMany] = useState<string[]>([]);
  const boxStart = useRef<Point2 | undefined>(undefined);
  const [box, setBox] = useState<{ a: Point2; b: Point2 }>();
  const [boxMode, setBoxMode] = useState(false);
  const copied = useRef<{ mode: typeof mode; objects: GraphObject[] } | undefined>(undefined);
  const [canPaste, setCanPaste] = useState(false);
  const obj = objects.find((o) => o.id === selected) ?? objects[0];
  const [message, setMessage] = useState('');
  const [play, setPlay] = useState('');
  const [pointAnimation, setPointAnimation] = useState<{ id: string; from: number; to: number }>();
  const [traceId, setTraceId] = useState('');
  const [trace, setTrace] = useState<Point2[]>([]);
  const [fbOpen, setFbOpen] = useState(false);
  const [replay, setReplay] = useState<{ frames: Project[]; step: number }>();
  const [format, setFormat] = useState('PNG');
  const [width, setWidth] = useState(1600);
  const [white, setWhite] = useState(true);
  const svg = useRef<SVGSVGElement>(null);
  const graphPane = useRef<HTMLElement>(null);
  const glCanvas = useRef<HTMLCanvasElement>(null);
  const glRenderer = useRef<WebGL3DRenderer | null>(null);
  const [webglReady, setWebglReady] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dynamicsOpen, setDynamicsOpen] = useState(false);
  const dyn = useDynamicalSystems(dynamicsOpen);
  const [dirtySliders, setDirtySliders] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const onFs = () => setIsFullscreen(document.fullscreenElement === graphPane.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  function toggleFullscreen() {
    const el = graphPane.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen?.().catch(() => {});
    }
  }
  const keyboardScope = dynamicsOpen ? JSON.stringify(['dynamics', dyn.presetId, dyn.kind]) : JSON.stringify([mode, obj?.id]);
  const [keyboardTarget, setKeyboardTarget] = useState<{
    scope: string;
    input: HTMLInputElement;
    label: string;
    initialValue: string;
    selection: [number, number];
  } | null>(null);
  if (keyboardTarget && keyboardTarget.scope !== keyboardScope) setKeyboardTarget(null);

  function openMathKeyboardFor(inputId: string, label: string) {
    const input = document.getElementById(inputId);
    if (!(input instanceof HTMLInputElement)) return;
    const end = input.value.length;
    const focused = document.activeElement === input;
    setKeyboardTarget({
      scope: keyboardScope, input, label, initialValue: input.value,
      selection: focused ? [input.selectionStart ?? end, input.selectionEnd ?? end] : [end, end],
    });
  }

  function closeMathKeyboard() {
    keyboardTarget?.input.focus({ preventScroll: true });
    setKeyboardTarget(null);
  }

  function applyMathDraft(draft: string) {
    if (!keyboardTarget) return;
    const { input } = keyboardTarget;
    if (input.isConnected && keyboardTarget.scope === keyboardScope) {
      const value = draft.replace(/\r?\n/g, ' ');
      if (dynamicsOpen) {
        const index = dyn.varNames.findIndex((name) => input.id === 'dyn-eq-' + name);
        if (index >= 0) dyn.setEquation(index, value);
      } else if (input.id === 'graph-formula') edit({ formula: value });
      else if (input.id === 'graph-domain') edit({ domain: value });
    }
    closeMathKeyboard();
  }

  function handleLoadPreset(preset: GraphPreset) {
    const presetObjects = preset.objects.map((item, idx) => {
      const created = createObject(item.kind, preset.mode, idx);
      created.name = item.name;
      created.formula = item.formula;
      if (item.domain !== undefined) created.domain = item.domain;
      if (item.color) created.color = item.color;
      return created;
    });
    commit({
      ...project,
      mode: preset.mode,
      [preset.mode]: {
        ...project[preset.mode],
        objects: presetObjects,
        view: { ...view },
      },
    });
    const firstId = presetObjects[0]?.id ?? '';
    select(firstId);
    setEditing(firstId || null);
  }
  const file = useRef<HTMLInputElement>(null);
  const past = useRef<Project[]>([]),
    future = useRef<Project[]>([]);
  const drag = useRef<{
    x: number;
    y: number;
    view: typeof view;
    point?: GraphObject;
    pointStart?: Point2;
    label?: { object: GraphObject; x: number; y: number };
    pan: boolean;
    started: boolean;
  } | null>(null);
  const [math, setMath] = useState<typeof import('../utils/graphMathTypeset')>();
  const requiresMath = objects.some((o) => o.label && o.visible && o.labelText && o.labelMode !== 'Text');
  useEffect(() => {
    if (requiresMath && !math)
      import('../utils/graphMathTypeset')
        .then(setMath)
        .catch(() => setMessage('Could not load the math renderer. Reload the page and try again.'));
  }, [requiresMath, math]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const objectOpen = !!obj && editing === obj.id;
  const objectPanel = useRef<HTMLDivElement>(null);
  const objectTrigger = useRef<HTMLButtonElement>(null);
  const settings = useRef<HTMLDivElement>(null);
  const gear = useRef<HTMLButtonElement>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [requestCount, setRequestCount] = useState(0);
  const [dailyUsed, setDailyUsed] = useState(0);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiFixing, setAiFixing] = useState(false);
  const [aiSlow, setAiSlow] = useState(false);
  const [aiError, setAiError] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  useEffect(() => {
    if (!aiFixing) {
      setAiSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setAiSlow(true), 45_000);
    return () => window.clearTimeout(timer);
  }, [aiFixing]);
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;
    const syncUsage = async (nextSession: Session | null) => {
      if (!active) return;
      setSession(nextSession);
      if (!nextSession) {
        setRequestCount(0);
        setDailyUsed(0);
        return;
      }
      const usage = await getUserRequestCount(nextSession.user.id);
      if (active) {
        setRequestCount(usage.total);
        setDailyUsed(usage.daily);
      }
    };
    client.auth.getSession().then(({ data }) => syncUsage(data.session));
    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      syncUsage(nextSession);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;
    const refresh = () => {
      void getUserRequestCount(userId).then((usage) => {
        setRequestCount(usage.total);
        setDailyUsed(usage.daily);
      });
    };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [session?.user?.id]);

  async function handleAiButtonClick() {
    if (!isSupabaseConfigured || !supabase) {
      setMessage(GENERIC_AI_ERROR);
      return;
    }
    if (!session) {
      setAuthOpen(true);
      return;
    }
    setAiError('');
    setAiOpen((prev) => !prev);
    const usage = await getUserRequestCount(session.user.id);
    setRequestCount(usage.total);
    setDailyUsed(usage.daily);
  }
  async function handleRunAiFix() {
    if (!session) {
      setAuthOpen(true);
      return;
    }
    if (dailyUsed >= FREE_DAILY_LIMIT) {
      const latest = await getUserRequestCount(session.user.id);
      setRequestCount(latest.total);
      setDailyUsed(latest.daily);
      if (latest.daily >= FREE_DAILY_LIMIT) {
        setPricingOpen(true);
        return;
      }
    }
    const instruction = aiPrompt.trim();
    if (!instruction || aiFixing) return;
    setAiFixing(true);
    setAiError('');
    setMessage('');
    try {
      const result = await requestAiGraphFix(
        JSON.stringify(project),
        instruction,
        session.access_token,
      );
      const nextProject = readProject(normalizeProjectJson(result.fixedJson, project));
      commit(nextProject);
      setAiPrompt('');
      if (typeof result.dailyUsed === 'number') setDailyUsed(result.dailyUsed);
      if (typeof result.requestCount === 'number') setRequestCount(result.requestCount);
    } catch (err) {
      if (err instanceof DailyLimitError) {
        if (typeof err.dailyUsed === 'number') setDailyUsed(err.dailyUsed);
        setPricingOpen(true);
      } else {
        setAiError(err instanceof Error && /sign in/i.test(err.message) ? err.message : GENERIC_AI_ERROR);
      }
    } finally {
      setAiFixing(false);
    }
  }
  const [canvas, setCanvas] = useState({ width: 800, height: 600 });
  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: box }]) => {
      if (!box.width || !box.height) return;
      const ratio = box.width / box.height;
      // Keep a consistent drawing scale while extending the longer axis.
      const width = Math.min(2400, Math.max(800, 600 * ratio));
      setCanvas({ width, height: width / ratio });
    });
    observer.observe(svg.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!settingsOpen && !objectOpen) return;
    const panel = objectOpen ? objectPanel.current : settings.current;
    const trigger = objectOpen ? objectTrigger.current : gear.current;
    const close = () => {
      setEditing(null);
      setSettingsOpen(false);
    };
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Node && !panel?.contains(e.target) && !trigger?.contains(e.target)) close();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close();
        trigger?.focus();
      }
    };
    panel?.scrollTo(0, 0);
    panel?.focus({ preventScroll: true });
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [settingsOpen, objectOpen, editing]);
  const [intersectMode, setIntersectMode] = useState(false);
  const useWebGL3D = mode === '3D' && webglReady && !replay && !exporting;
  const {
    content,
    errors,
    tick,
    scale: plotScale,
    scaleY,
    frame,
    axes,
    constants,
    customFns,
    candidateIntersections,
    resolvedPoints,
    geometry,
    geometryObjects,
    descriptions,
  } = useMemo(
    () =>
      draw(
        scene,
        mode,
        canvas.width,
        canvas.height,
        math?.typeset,
        intersectMode || v.snapGeometry,
        useWebGL3D,
      ),
    [scene, mode, canvas, math, intersectMode, v.snapGeometry, useWebGL3D],
  );

  useEffect(() => {
    const el = glCanvas.current;
    if (!el || mode !== '3D' || replay) {
      setWebglReady(false);
      return;
    }
    try {
      const renderer = new WebGL3DRenderer(el);
      glRenderer.current = renderer;
      setWebglReady(true);
      return () => {
        renderer.dispose();
        if (glRenderer.current === renderer) glRenderer.current = null;
        setWebglReady(false);
      };
    } catch {
      setWebglReady(false);
    }
  }, [mode, replay]);

  useEffect(() => {
    if (!useWebGL3D || !glRenderer.current) return;
    glRenderer.current.render(scene, frame.W, frame.H, plotScale, scaleY);
  }, [useWebGL3D, scene, frame.W, frame.H, plotScale, scaleY]);
  const [construction, setConstruction] = useState<Definition>();
  const [tool3D, setTool3D] = useState<{ tool: Tool3D; inputs: string[]; params: string[] } | null>(null);
  const [freePointMode, setFreePointMode] = useState(false);
  const [constructionError, setConstructionError] = useState('');
  const editedConstruction = definitionFor(obj);
  const pickable = (id: string) => {
    const shape = geometry.read(id).value;
    return !!shape && (accepts('path', shape) || shape.kind === 'implicit');
  };
  const bounds = { xMin: v.x - frame.xSpan / 2, xMax: v.x + frame.xSpan / 2,
    yMin: v.y - frame.ySpan / 2, yMax: v.y + frame.ySpan / 2 };

  function addConstruction(d: Definition) {
    if (objects.length >= objectLimit) {
      setConstructionError('Object limit reached.');
      return;
    }
    const object = createObject('Construction', '2D', objects.length);
    object.name = d.operation;
    object.formula = JSON.stringify({ ...d, inputs: d.inputs.filter(Boolean) });
    const next = [...objects, object];
    const { error } = resolveGeometry(next, constants, customFns, bounds).read(object.id);
    if (error) {
      setConstructionError(error);
      return;
    }
    try {
      const solved = constraintResiduals[d.operation]
        ? solveGeometryConstraints(next, constants, customFns, bounds, undefined, object.id)
        : undefined;
      change({ objects: solved ?? next });
    } catch (error) {
      setConstructionError(error instanceof Error ? error.message : 'The constraints could not be applied.');
      return;
    }
    select(object.id);
    setConstruction(undefined);
    setConstructionError('');
  }
  function pickConstruction(id: string) {
    if (!construction) return;
    const tool = tools[construction.operation];
    const inputs = [...construction.inputs];
    const position = inputs.findIndex((input) => !input);
    const i = position < 0 ? inputs.length : position;
    const type = tool.inputs[i] ?? tool.more;
    const value = geometry.read(id).value;
    if (!type || (!value && construction.operation !== 'Is defined') || (value && !accepts(type, value))) return;
    inputs[i] = id;
    setConstruction({ ...construction, inputs });
    setConstructionError('');
  }
  useEffect(() => {
    if (!construction && !freePointMode) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConstruction(undefined);
        setFreePointMode(false);
        setConstructionError('');
      }
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [construction, freePointMode]);

  const [midpointMode, setMidpointMode] = useState(false);
  const [midpointFirstId, setMidpointFirstId] = useState<string | null>(null);
  useEffect(() => {
    if (!midpointMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMidpointMode(false);
        setMidpointFirstId(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [midpointMode]);
  function handleMidpointPick(pickedId: string) {
    const target = objects.find((x) => x.id === pickedId);
    if (!target || objects.length >= objectLimit) return;
    const count = objects.filter((x) => x.kind === 'Midpoint').length + 1;
    if (geometry.read(target.id).value?.kind === 'segment') {
      const m = createObject('Midpoint', '2D', objects.length);
      m.formula = target.id;
      m.name = `Midpoint ${count}`;
      change({ objects: [...objects, m] });
      select(m.id);
      setMidpointFirstId(null);
      setMidpointMode(false);
      return;
    }
    if (geometry.read(target.id).value?.kind === 'point') {
      if (!midpointFirstId) {
        setMidpointFirstId(target.id);
      } else if (midpointFirstId !== target.id) {
        const m = createObject('Midpoint', '2D', objects.length);
        m.formula = `${midpointFirstId}; ${target.id}`;
        m.name = `Midpoint ${count}`;
        change({ objects: [...objects, m] });
        select(m.id);
        setMidpointFirstId(null);
        setMidpointMode(false);
      }
    }
  }
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolSearch, setToolSearch] = useState('');
  const [constructionInfoOpen, setConstructionInfoOpen] = useState(false);
  const [mobileObjectsOpen, setMobileObjectsOpen] = useState(false);
  const editorRef = useRef<HTMLElement>(null);
  const hamburgerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mobileObjectsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        e.target instanceof Node &&
        !editorRef.current?.contains(e.target) &&
        !hamburgerRef.current?.contains(e.target)
      ) {
        setMobileObjectsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileObjectsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [mobileObjectsOpen]);
  const toolsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!toolsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !toolsRef.current?.contains(e.target)) {
        setToolsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setToolsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [toolsOpen]);
  const [regionMode, setRegionMode] = useState(false);
  const [regionManual, setRegionManual] = useState(false);
  const [regionBoundaryIds, setRegionBoundaryIds] = useState<string[]>([]);
  const [hoverRegion, setHoverRegion] = useState<{ solved: SolvedRegion; seed: [number, number] } | null>(null);
  const [regionFeedback, setRegionFeedback] = useState('');
  useEffect(() => {
    if (!regionMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRegionMode(false);
        setRegionBoundaryIds([]);
        setHoverRegion(null);
        setRegionFeedback('');
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [regionMode]);
  function getRegionCandidates(): GraphObject[] {
    const axisX = createVirtualAxis('x');
    const axisY = createVirtualAxis('y');
    if (regionManual && regionBoundaryIds.length > 0) {
      const list: GraphObject[] = [];
      for (const id of regionBoundaryIds) {
        if (id === '__axis_x__') list.push(axisX);
        else if (id === '__axis_y__') list.push(axisY);
        else {
          const found = geometryObjects.find((o) => o.id === id);
          if (found) list.push(found);
        }
      }
      return list;
    }
    const list = geometryObjects.filter(
      (o) => o.visible && (isIntersectable(o.kind) || o.kind === 'Polygon'),
    );
    if (v.axes) list.push(axisX, axisY);
    return list;
  }
  function solveRegionAt(wx: number, wy: number): SolvedRegion | null {
    const xMin = v.x - frame.xSpan / 2;
    const xMax = v.x + frame.xSpan / 2;
    const yMin = v.y - frame.ySpan / 2;
    const yMax = v.y + frame.ySpan / 2;
    if (regionManual && regionBoundaryIds.length > 0) {
      return solveBoundedRegion(
        getRegionCandidates(),
        [wx, wy],
        geometryObjects,
        constants,
        customFns,
        xMin,
        xMax,
        yMin,
        yMax,
      );
    }
    const objOnly = geometryObjects.filter(
      (o) => o.visible && (isIntersectable(o.kind) || o.kind === 'Polygon'),
    );
    const direct = solveBoundedRegion(
      objOnly,
      [wx, wy],
      geometryObjects,
      constants,
      customFns,
      xMin,
      xMax,
      yMin,
      yMax,
    );
    if (direct && direct.status === 'ok') return direct;
    if (v.axes) {
      return solveBoundedRegion(
        [...objOnly, createVirtualAxis('x'), createVirtualAxis('y')],
        [wx, wy],
        geometryObjects,
        constants,
        customFns,
        xMin,
        xMax,
        yMin,
        yMax,
      );
    }
    return direct;
  }
  const [segmentMode, setSegmentMode] = useState(false);
  const [segmentFirstId, setSegmentFirstId] = useState<string | null>(null);
  const [segmentCursor, setSegmentCursor] = useState<Point2 | null>(null);
  const [pendingSegmentPoint, setPendingSegmentPoint] = useState<{ object: GraphObject; world: Point2 }>();
  useEffect(() => {
    if (!segmentMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSegmentFirstId(null);
        setSegmentCursor(null);
        setPendingSegmentPoint(undefined);
        setSegmentMode(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [segmentMode]);
  function handleSegmentPick(existingId?: string, worldPos?: [number, number]) {
    let pickedId = existingId;
    let newPoint: GraphObject | null = null;
    if (!pickedId && worldPos) {
      let [px, py] = worldPos;
      if (v.snap) {
        const snap = (n: number) => Math.round(n / tick) * tick;
        px = snap(px);
        const yStep = axes?.yGrid ?? tick;
        py = Math.round(py / yStep) * yStep;
      }
      [px, py] = snapToObjects([px, py]);
      newPoint = createObject('Point', '2D', objects.length + Number(!!pendingSegmentPoint));
      newPoint.formula = `${round(px)}, ${round(py)}`;
      pickedId = newPoint.id;
    }
    const pointCount = Number(!!newPoint) + Number(!!pendingSegmentPoint);
    if (!pickedId || objects.length + pointCount + 1 > objectLimit) return;
    if (!segmentFirstId) {
      if (newPoint) setPendingSegmentPoint({ object: newPoint, world: newPoint.formula.split(', ').map(Number) as Point2 });
      setSegmentFirstId(pickedId);
      return;
    }
    const seg = createObject('Segment', '2D', objects.length + pointCount);
    seg.formula = `${segmentFirstId}; ${pickedId}`;
    const segCount = objects.filter((x) => x.kind === 'Segment').length + 1;
    seg.name = `Segment ${segCount}`;
    change({ objects: [...objects, ...(pendingSegmentPoint ? [pendingSegmentPoint.object] : []), ...(newPoint ? [newPoint] : []), seg] });
    select(seg.id);
    setSegmentFirstId(null);
    setSegmentCursor(null);
    setPendingSegmentPoint(undefined);
    setSegmentMode(false);
  }
  const [intersectFirstId, setIntersectFirstId] = useState<string | null>(null);
  const [hoverIntersect, setHoverIntersect] = useState<{
    idA: string;
    idB: string;
    index: number;
    world: [number, number];
    screen: [number, number];
  } | null>(null);
  function activateTool(tool: 'segment' | 'midpoint' | 'intersect' | 'region' | null) {
    setConstruction(undefined);
    setFreePointMode(false);
    setBoxMode(false);
    setConstructionError('');
    const nextSegment = tool === 'segment' ? !segmentMode : false;
    const nextMidpoint = tool === 'midpoint' ? !midpointMode : false;
    const nextIntersect = tool === 'intersect' ? !intersectMode : false;
    const nextRegion = tool === 'region' ? !regionMode : false;
    setSegmentMode(nextSegment);
    setSegmentFirstId(null);
    setSegmentCursor(null);
    setPendingSegmentPoint(undefined);
    setMidpointMode(nextMidpoint);
    setMidpointFirstId(null);
    setIntersectMode(nextIntersect);
    setIntersectFirstId(null);
    setHoverIntersect(null);
    setRegionMode(nextRegion);
    setRegionBoundaryIds([]);
    setHoverRegion(null);
    setRegionFeedback('');
    setToolsOpen(false);
  }
  const activeToolLabel = construction?.operation ?? (freePointMode ? 'Free point' : segmentMode
    ? 'Segment'
    : midpointMode
      ? 'Midpoint'
      : intersectMode
        ? 'Intersect'
        : regionMode
          ? 'Shade'
          : null);
  function createIntersection(idA: string, idB: string, index?: number) {
    if (objects.length >= objectLimit) return;
    const o = createObject('Intersection', mode, objects.length);
    try {
      if (!geometry.intersectionPoints(idA, idB).length) {
        setMessage('No isolated intersection was found in the graph window.');
        return;
      }
    } catch {
      setMessage('These objects do not have a supported intersection.');
      return;
    }
    o.domain = [bounds.xMin, bounds.xMax, bounds.yMin, bounds.yMax].join(', ');
    o.formula = typeof index === 'number' ? `${idA}; ${idB}; ${index}` : `${idA}; ${idB}`;
    const count = objects.filter((x) => x.kind === 'Intersection').length + 1;
    o.name = `Intersection ${count}`;
    change({ objects: [...objects, o] });
    select(o.id);
    setIntersectFirstId(null);
    setHoverIntersect(null);
    setIntersectMode(false);
  }
  function handleIntersectPick(pickedId: string) {
    const target = objects.find((x) => x.id === pickedId);
    if (!target || !pickable(target.id) || objects.length >= objectLimit) return;
    if (!intersectFirstId) {
      setIntersectFirstId(pickedId);
    } else if (intersectFirstId !== pickedId) {
      createIntersection(intersectFirstId, pickedId);
    }
  }
  const exportWidth = (w: number) => Math.round(w * Math.min(1, (frame.W / frame.H) * 1.5));
  const [history, setHistory] = useState({ undo: false, redo: false });
  function sync() {
    setHistory({ undo: !!past.current.length, redo: !!future.current.length });
  }
  function commit(next: Project, record = true) {
    if (record) {
      past.current.push(project);
      if (past.current.length > 60) past.current.shift();
      future.current = [];
      sync();
    }
    setProject(next);
    setMessage('');
    setPlay('');
    setPointAnimation(undefined);
    setReplay(undefined);
  }
  function travel(back: boolean) {
    const target = (back ? past : future).current.pop();
    if (!target) return;
    (back ? future : past).current.push(project);
    commit(target, false);
    sync();
  }
  function startReplay() {
    if (replay) { setReplay(undefined); return; }
    activateTool(null);
    setPlay('');
    setPointAnimation(undefined);
    const frames = [...past.current, project, ...future.current.slice().reverse()];
    if (frames.length > 1) setReplay({ frames, step: 0 });
  }

  useEffect(() => {
    if (!replay) return;
    const next = setTimeout(() => setReplay((previous) => {
      if (!previous || previous.step + 1 >= previous.frames.length) return undefined;
      return { ...previous, step: previous.step + 1 };
    }), 550);
    return () => clearTimeout(next);
  }, [replay]);

  function change(patch: Partial<Scene>, record = true) {
    commit({ ...project, [mode]: { ...scene, ...patch } }, record);
  }
  function camera(patch: Partial<typeof view>, record = true) {
    change({ view: { ...v, ...patch } }, record);
  }
  function edit(patch: Partial<GraphObject>, target = obj, record = true) {
    change({ objects: objects.map((o) => (o.id === target.id ? { ...o, ...patch } : o)) }, record);
  }
  function selectObject(o: GraphObject, extend = false) {
    const ids = o.group && !extend ? objects.filter((item) => item.group === o.group).map((item) => item.id) : [o.id];
    selectMany((previous) => extend
      ? previous.includes(o.id) ? previous.filter((id) => id !== o.id) : [...previous, o.id]
      : ids);
    select(o.id);
  }

  const chosen = objects.filter((o) => selection.includes(o.id));
  const activeSelection = chosen.length ? chosen : obj ? [obj] : [];
  function copyObjects() {
    if (!activeSelection.length) return;
    copied.current = { mode, objects: activeSelection };
    setCanPaste(true);
  }

  function pasteObjects() {
    const clipboard = copied.current;
    if (!clipboard || clipboard.mode !== mode || objects.length + clipboard.objects.length > objectLimit) return;
    const ids = new Map(clipboard.objects.map((o) => [o.id, String(crypto.randomUUID())]));
    const groups = new Map<string, string>();
    const mapId = (id: string) => ids.get(id.trim()) ?? id;
    const pasted = clipboard.objects.map((object) => {
      const definition = definitionFor(object);
      let formula = object.formula;
      if (definition) formula = JSON.stringify({ ...definition, inputs: definition.inputs.map(mapId) });
      else if (['Segment', 'Midpoint', 'Intersection'].includes(object.kind)) formula = formula.split(';').map(mapId).join('; ');
      else if (object.kind === 'Region') {
        const [parents, seed] = formula.split('|');
        formula = parents.split(',').map(mapId).join(',') + '|' + (seed ?? '');
      }
      if (object.group && !groups.has(object.group)) groups.set(object.group, crypto.randomUUID());
      return { ...object, id: ids.get(object.id)!, group: groups.get(object.group) ?? '', formula,
        name: object.name.slice(0, 55) + ' copy' };
    });
    change({ objects: [...objects, ...pasted] });
    selectMany(pasted.map((o) => o.id));
    select(pasted[0].id);
  }

  function groupSelection(ungroup = false) {
    const ids = new Set(activeSelection.map((o) => o.id));
    const group = ungroup ? '' : crypto.randomUUID();
    change({ objects: objects.map((o) => ids.has(o.id) ? { ...o, group } : o) });
  }

  function reorderObject(offset: number) {
    const index = objects.findIndex((o) => o.id === obj?.id);
    if (index < 0 || index + offset < 0 || index + offset >= objects.length) return;
    const next = [...objects];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    change({ objects: next });
  }

  function fitObjects() {
    const points: Point2[] = [];
    for (const object of objects) {
      if (!object.visible) continue;
      const value = geometry.read(object.id).value;
      if (!value) continue;
      if (isLinear(value) && (value.kind === 'line' || value.kind === 'ray')) {
        points.push(value.a, value.b);
        continue;
      }
      try {
        const bounds = tools['Bounding box'].calculate([value], [], [], constants);
        if (bounds.kind === 'point') points.push(bounds.at);
        else if (bounds.kind === 'polygon') points.push(...bounds.points);
        else if (isLinear(bounds)) points.push(bounds.a, bounds.b);
      } catch { /* Unbounded plots have no finite extents to fit. */ }
    }
    if (!points.length) return;
    const min = points.reduce(([a, b], [x, y]) => [Math.min(a, x), Math.min(b, y)], points[0]);
    const max = points.reduce(([a, b], [x, y]) => [Math.max(a, x), Math.max(b, y)], points[0]);
    const width = max[0] - min[0], height = max[1] - min[1];
    camera({ x: clamp(min[0] + width / 2, -1e6, 1e6), y: clamp(min[1] + height / 2, -1e6, 1e6),
      span: clamp(1.22 * Math.max(2, width, height * frame.W / frame.H), 0.1, 10000),
      heightSpan: v.equalUnits ? 0 : clamp(1.22 * Math.max(2, height), 0.1, 10000) });
  }

  function snapToObjects(p: Point2, exclude?: string): Point2 {
    if (!v.snapGeometry) return p;
    let best = p, distance = 14;
    const compare = (q: Point2) => {
      const d = Math.hypot((q[0] - p[0]) * plotScale, (q[1] - p[1]) * scaleY);
      if (d < distance) {
        distance = d;
        best = q;
      }
    };
    for (const q of resolvedPoints) if (q.id !== exclude) compare(q.world);
    for (const q of candidateIntersections) if (q.idA !== exclude && q.idB !== exclude) compare(q.world);
    if (best !== p) return best;
    for (const object of objects) {
      if (!object.visible || object.id === exclude) continue;
      const value = geometry.read(object.id).value;
      if (value && accepts('path', value)) {
        try { compare(closest(p, value)); } catch { /* An empty path has no snap target. */ }
      }
    }
    return best;
  }

  function add(kind: Kind) {
    const o = createObject(kind, mode, objects.length);
    if (!sliders.a) o.formula = o.formula.replace('a * ', '');
    change({ objects: [...objects, o] });
    select(o.id);
    if (kind === 'Label') setEditing(o.id);
  }
  function zoom(factor: number) {
    const span = clamp(v.span * factor, 0.1, 10000);
    const heightSpan = (v.heightSpan * span) / v.span;
    if (!v.heightSpan || (heightSpan >= 0.1 && heightSpan <= 10000)) camera({ span, heightSpan });
  }
  useEffect(() => {
    function save() {
      try {
        localStorage.setItem(storageKey, JSON.stringify(project));
      } catch {
        setMessage('Autosave unavailable. Save a project file to keep your work.');
      }
    }
    save();
  }, [project]);
  useEffect(() => {
    if (!play) return;
    const timer = setInterval(
      () =>
        setProject((p) => {
          const current = p[p.mode],
            s = current.sliders[play];
          if (!s) return p;
          const next = Number((s.value + s.step).toPrecision(12));
          const value = next > s.max ? s.min : next;
          return { ...p, [p.mode]: { ...current, sliders: { ...current.sliders, [play]: { ...s, value } } } };
        }),
      100,
    );
    return () => clearInterval(timer);
  }, [play]);
  const tracePoint = resolvedPoints.find((p) => p.id === traceId)?.world;
  const traceX = tracePoint?.[0], traceY = tracePoint?.[1];
  useEffect(() => {
    if (traceX === undefined || traceY === undefined || !traceId) return;
    const next = requestAnimationFrame(() => setTrace((previous) => {
      const last = previous.at(-1);
      return last && last[0] === traceX && last[1] === traceY ? previous : [...previous.slice(-499), [traceX, traceY]];
    }));
    return () => cancelAnimationFrame(next);
  }, [traceId, traceX, traceY]);

  useEffect(() => {
    if (!pointAnimation) return;
    const { id, from, to } = pointAnimation;
    const timer = setInterval(() => {
      setProject((p) => {
        const scene = p['2D'];
        const objects = scene.objects.map((o) => {
          if (o.id !== id || o.locked) return o;
          const d = definitionFor(o);
          if (!d || d.operation !== 'Point on object') return o;
          const value = Number(d.parameters[0]);
          const next = Number.isFinite(value) ? value + (to - from) / 120 : from;
          return { ...o, formula: JSON.stringify({ ...d, parameters: [String(next > to || next < from ? from : next)] }) };
        });
        return { ...p, '2D': { ...scene, objects } };
      });
    }, 33);
    return () => clearInterval(timer);
  }, [pointAnimation]);

  function animateSelectedPoint() {
    if (!obj || !editedConstruction || obj.locked) return;
    if (pointAnimation?.id === obj.id) { setPointAnimation(undefined); return; }
    const path = geometry.read(editedConstruction.inputs[0]).value;
    if (!path) return;
    const [from, to] = path.kind === 'circle' ? [0, 2 * Math.PI]
      : path.kind === 'curve' ? [Math.min(path.from, path.to), Math.max(path.from, path.to)]
        : path.kind === 'polygon' ? [0, path.points.length]
          : path.kind === 'ray' ? [0, 4] : path.kind === 'line' ? [-2, 2] : [0, 1];
    past.current.push(project);
    if (past.current.length > 60) past.current.shift();
    future.current = [];
    sync();
    setPlay('');
    setPointAnimation({ id: obj.id, from, to });
  }

  const replayScene = useMemo(() => {
    if (!replay) return undefined;
    const preview = replay.frames[replay.step];
    return draw(preview[preview.mode], preview.mode, canvas.width, canvas.height, math?.typeset);
  }, [replay, canvas, math]);
  const nextSlider = 'abcdklmnpqrsuw'.split('').find((k) => !sliders[k]);
  const isPlot =
    obj &&
    (['Function', 'Surface', 'Polar', 'Parametric'].includes(obj.kind) ||
      (mode === '3D' && obj.kind === 'Implicit'));
  return (
    <main className="worksheet-tool graph-tool">
      <div className="worksheet-shell">
        <header className="worksheet-header">
          <Link to="/" className="x-home" aria-label="Back to homepage">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
            </svg>
          </Link>
          <h1>2D &amp; 3D Graph Studio</h1>
          <div className="graph-row graph-files">
            <button disabled={!history.undo} onClick={() => travel(true)}>
              Undo
            </button>
            <button disabled={!history.redo} onClick={() => travel(false)}>
              Redo
            </button>
            <button disabled={!history.undo && !history.redo && !replay} onClick={startReplay}>
              {replay ? 'Stop replay' : 'Replay history'}
            </button>
            <input
              hidden
              ref={file}
              type="file"
              accept=".json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  if (f.size > 3000000) throw Error();
                  const imported = readProject(await f.text());
                  activateTool(null);
                  commit(imported);
                  selectMany([]);
                  select('');
                } catch {
                  setMessage('Cannot open this file. Choose a Graph Studio JSON project under 3 MB.');
                }
              }}
            />
            <button onClick={() => file.current?.click()}>Open</button>
            <button
              onClick={() =>
                download(
                  new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
                  'graph-project.json',
                )
              }
            >
              Save project
            </button>
            <button type="button" className="ai-fix-btn" onClick={handleAiButtonClick}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3l1.9 5.8L20 10.7l-6.1 1.9L12 18.4l-1.9-5.8L4 10.7l6.1-1.9L12 3z" />
              </svg>
              AI Fix
            </button>
          </div>
        </header>
        {aiOpen && session && (
          <div className="graph-ai-panel">
            <div className="graph-ai-meta">
              <span>
                Signed in as <strong>{session.user.email}</strong>
              </span>
              <span className="graph-ai-usage">
                Today: {dailyUsed}/{FREE_DAILY_LIMIT} (Total: {requestCount})
              </span>
              <div className="graph-ai-actions">
                <button type="button" className="worksheet-primary" onClick={() => setPricingOpen(true)}>
                  Upgrade
                </button>
                <button
                  type="button"
                  className="graph-ai-signout"
                  aria-label="Sign out"
                  title="Sign out"
                  onClick={() => {
                    supabase?.auth.signOut();
                    setAiOpen(false);
                  }}
                >
                  <LogOut size={17} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="graph-ai-row">
              <textarea
                rows={1}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Describe what to add or change (e.g. 'Plot y = x^2 - 4 in blue and add a tangent at x = 2')..."
                disabled={aiFixing}
              />
              <button
                type="button"
                className="worksheet-primary"
                onClick={handleRunAiFix}
                disabled={aiFixing || !aiPrompt.trim()}
              >
                {aiFixing ? 'Applying...' : 'Apply AI Fix'}
              </button>
            </div>
            {aiError && (
              <p className="graph-ai-error" role="alert">
                {aiError}
              </p>
            )}
          </div>
        )}
        {message && (
          <p role="alert" className="worksheet-error">
            {message}
          </p>
        )}
        <div className="worksheet-workspace">
          {aiFixing && (
            <div className="graph-ai-overlay" aria-live="polite">
              <div className="graph-ai-scan" />
              <span>AI is updating your graph...</span>
              {aiSlow && (
                <p className="graph-ai-slow-hint">Upgrade for faster response</p>
              )}
            </div>
          )}
          <section ref={editorRef} className={`worksheet-card graph-editor${mobileObjectsOpen ? ' is-mobile-open' : ''}`}>
            <div className="graph-editor-head">
              <h2>{dynamicsOpen ? 'Dynamical Systems' : 'Objects'}</h2>
              <button
                type="button"
                className="graph-mobile-close"
                aria-label="Close objects panel"
                onClick={() => setMobileObjectsOpen(false)}
              >
                &times;
              </button>
            </div>
            {dynamicsOpen ? (
              <DynamicsPanel
                presetId={dyn.presetId}
                onSelectPreset={dyn.selectPreset}
                kind={dyn.kind}
                onKindChange={dyn.setKind}
                varNames={dyn.varNames}
                equations={dyn.equations}
                onEquationChange={dyn.setEquation}
                initial={dyn.initial}
                onInitialChange={dyn.setInitialVal}
                extraInitials={dyn.extraInitials}
                onAddExtraInitial={dyn.addExtraInitial}
                onRemoveExtraInitial={dyn.removeExtraInitial}
                perturbation={dyn.perturbation}
                onPerturbationChange={dyn.setPerturbation}
                params={dyn.params}
                onParamChange={dyn.setParamVal}
                solver={dyn.solver}
                onSolverChange={dyn.setSolver}
                t0={dyn.t0}
                tEnd={dyn.tEnd}
                dt={dyn.dt}
                tol={dyn.tol}
                onTimeConfigChange={dyn.setTimeConfig}
                iterations={dyn.iterations}
                transient={dyn.transient}
                onMapConfigChange={dyn.setMapConfig}
                projection={dyn.projection}
                onProjectionChange={dyn.setProjection}
                warning={dyn.odeMain?.warning}
                sweepParamIdx={dyn.sweepParamIdx}
                onSweepParamIdxChange={dyn.setSweepParamIdx}
                pMin={dyn.pMin}
                pMax={dyn.pMax}
                onSweepRangeChange={dyn.setSweepRange}
                onRunBifurcation={dyn.runBifurcation}
                onRunLyapunov={dyn.runLyapunov}
                onRunPoincare={dyn.runPoincare}
                onRunEquilibria={dyn.runEquilibria}
                poincareVar={dyn.poincareVar}
                poincareVal={dyn.poincareVal}
                poincareDir={dyn.poincareDir}
                onPoincareDirChange={dyn.setPoincareDir}
                onPoincareConfigChange={dyn.setPoincareConfig}
                equilibria={dyn.equilibria}
                showVectorField={dyn.showVectorField}
                onToggleVectorField={dyn.toggleVectorField}
                onRunManifolds={dyn.runManifolds}
                onRunBasin={dyn.runBasin}
                onRunDimensions={dyn.runDimensions}
                onAddVariable={dyn.addVariable}
                onRemoveVariable={dyn.removeLastVariable}
                onAddParameter={dyn.addParameter}
                onRemoveParameter={dyn.removeParameter}
                onOpenMathKeyboard={openMathKeyboardFor}
              />
            ) : (
              <>
            <div className="graph-list">
              {objects.map((o) => (
                <div key={o.id} className="graph-row graph-object" data-selected={obj === o || selection.includes(o.id)}>
                  <input
                    type="checkbox"
                    checked={o.visible}
                    aria-label={'Show ' + (o.name || o.kind)}
                    onChange={() => edit({ visible: !o.visible }, o)}
                  />
                  <button
                    className={`graph-object-summary${
                      intersectFirstId === o.id ||
                      segmentFirstId === o.id ||
                      midpointFirstId === o.id ||
                      (regionMode && regionManual && regionBoundaryIds.includes(o.id))
                        ? ' is-intersect-first'
                        : ''
                    }`}
                    aria-pressed={obj === o || selection.includes(o.id)}
                    onClick={(e) => {
                      if (construction && mode === '2D') {
                        pickConstruction(o.id);
                        return;
                      }
                      if (midpointMode && mode === '2D') {
                        handleMidpointPick(o.id);
                        return;
                      }
                      if (
                        regionMode &&
                        regionManual &&
                        mode === '2D' &&
                        geometryObjects.some((target) => target.id === o.id && (isIntersectable(target.kind) || target.kind === 'Polygon'))
                      ) {
                        setRegionBoundaryIds((prev) =>
                          prev.includes(o.id) ? prev.filter((id) => id !== o.id) : [...prev, o.id],
                        );
                        return;
                      }
                      if (segmentMode && mode === '2D' && geometry.read(o.id).value?.kind === 'point') {
                        handleSegmentPick(o.id);
                        return;
                      }
                      if (intersectMode && mode === '2D' && pickable(o.id)) {
                        handleIntersectPick(o.id);
                        return;
                      }
                      setEditing(null);
                      selectObject(o, e.ctrlKey || e.metaKey || e.shiftKey);
                    }}
                  >
                    <strong>
                      <i style={{ background: o.color }} />
                      {errors.has(o.id) ? '\u26a0 ' : ''}
                      {o.name || o.kind}
                      {o.locked ? ' (locked)' : ''}
                    </strong>
                    <small title={o.formula}>
                      {o.kind === 'Construction'
                        ? descriptions.get(o.id) ?? errors.get(o.id) ?? 'Construction'
                        : o.kind === 'Label'
                        ? o.labelText || o.name
                        : o.kind === 'Intersection'
                          ? (() => {
                              const [idA, idB] = o.formula.split(';').map((s) => s.trim());
                              const nA = objects.find((x) => x.id === idA)?.name || 'Object A';
                              const nB = objects.find((x) => x.id === idB)?.name || 'Object B';
                              return `${nA} \u2229 ${nB}`;
                            })()
                          : o.kind === 'Segment'
                            ? (() => {
                                const [idA, idB] = o.formula.split(';').map((s) => s.trim());
                                const pA = objects.find((x) => x.id === idA);
                                const pB = objects.find((x) => x.id === idB);
                                return pA && pB ? `${pA.name} \u2014 ${pB.name}` : o.formula;
                              })()
                            : o.kind === 'Midpoint'
                              ? (() => {
                                  const parts = o.formula.split(';').map((s) => s.trim()).filter(Boolean);
                                  if (parts.length === 1) {
                                    const seg = objects.find((x) => x.id === parts[0]);
                                    return seg ? `Midpoint of ${seg.name}` : 'Undefined midpoint';
                                  }
                                  if (parts.length === 2) {
                                    const nA = objects.find((x) => x.id === parts[0])?.name || 'Point A';
                                    const nB = objects.find((x) => x.id === parts[1])?.name || 'Point B';
                                    return `Midpoint of ${nA} & ${nB}`;
                                  }
                                  return 'Undefined midpoint';
                                })()
                              : o.kind === 'Region'
                              ? (() => {
                                  const [idsPart, seedPart] = o.formula.split('|');
                                  const pids = (idsPart || '').split(',').filter(Boolean);
                                  const [sx, sy] = (seedPart || '').split(',').map(Number);
                                  const axisX = createVirtualAxis('x');
                                  const axisY = createVirtualAxis('y');
                                  const parents = pids
                                    .map((id) =>
                                      id === '__axis_x__'
                                        ? axisX
                                        : id === '__axis_y__'
                                          ? axisY
                                          : geometryObjects.find((x) => x.id === id),
                                    )
                                    .filter((x): x is GraphObject => !!x);
                                  if (parents.length !== pids.length || !Number.isFinite(sx) || !Number.isFinite(sy)) {
                                    return 'Undefined region';
                                  }
                                  const res = solveBoundedRegion(
                                    parents,
                                    [sx, sy],
                                    geometryObjects,
                                    constants,
                                    customFns,
                                    v.x - frame.xSpan / 2,
                                    v.x + frame.xSpan / 2,
                                    v.y - frame.ySpan / 2,
                                    v.y + frame.ySpan / 2,
                                    o.labelFlags,
                                  );
                                  return res && res.status === 'ok'
                                    ? `Area: ${res.exact ? '' : '~'}${Number(res.area.toFixed(4))} sq units`
                                    : res?.status === 'unbounded'
                                      ? 'Unbounded region'
                                      : 'Undefined region';
                                })()
                              : o.formula || 'Enter a formula'}
                    </small>
                  </button>
                  <button
                    className="graph-gear"
                    aria-label={'Settings for ' + (o.name || o.kind)}
                    title="Object settings"
                    aria-expanded={editing === o.id}
                    aria-controls="object-settings"
                    onClick={(e) => {
                      objectTrigger.current = e.currentTarget;
                      setSettingsOpen(false);
                      select(o.id);
                      setEditing(editing === o.id ? null : o.id);
                    }}
                  >
                    <GearIcon />
                  </button>
                </div>
              ))}
            </div>
            {mode === '2D' && (
              <div className="graph-row graph-actions graph-selection-actions">
                {chosen.length > 1 && <small>{chosen.length} selected</small>}
                <button type="button" onClick={copyObjects} disabled={!activeSelection.length}>Copy</button>
                <button type="button" onClick={pasteObjects} disabled={!canPaste || copied.current?.mode !== mode ||
                  objects.length + (copied.current?.objects.length ?? 0) > objectLimit}>Paste</button>
                <button type="button" disabled={chosen.length < 2} onClick={() => groupSelection()}>Group</button>
                <button type="button" disabled={!activeSelection.some((o) => o.group)} onClick={() => groupSelection(true)}>Ungroup</button>
              </div>
            )}
            {!obj && <p>Choose an object to start plotting.</p>}
            <CustomSelect
              ariaLabel="Add object"
              value=""
              placeholder={'+\u00A0\u00A0Add object'}
              disabled={objects.length >= objectLimit}
              options={kinds(mode)
                .filter((k) => k !== 'Intersection' && k !== 'Region' && k !== 'Midpoint' && k !== 'Construction')
                .map((k) => ({ value: k, label: k }))}
              onChange={(val) => add(val as Kind)}
            />
            {obj && (
              <div
                ref={objectPanel}
                id="object-settings"
                className="graph-options graph-object-options worksheet-card"
                inert={!objectOpen}
                role="region"
                aria-label="Object settings"
                tabIndex={-1}
              >
                <div className="worksheet-section-bar">
                  <h2>
                    <SlidersHorizontal size={15} aria-hidden="true" />
                    <span>{obj.kind} settings</span>
                  </h2>
                  <button
                    aria-label="Close object settings"
                    onClick={() => {
                      setEditing(null);
                      objectTrigger.current?.focus();
                    }}
                  >
                    &times;
                  </button>
                </div>
                <fieldset disabled={obj.locked}>
                  <div className="graph-field">
                    <label htmlFor="graph-name">
                      <Tag size={12} aria-hidden="true" />
                      <span>Name</span>
                    </label>
                    <input
                      id="graph-name"
                      type="text"
                      maxLength={60}
                      value={obj.name}
                      onChange={(e) => edit({ name: e.target.value })}
                    />
                  </div>
                  {editedConstruction && (
                    <GeometryToolForm definition={editedConstruction} objects={objects} resolve={geometry.read}
                      exclude={dependentIds(obj.id, objects)} update={(definition) => edit({ formula: JSON.stringify(definition) })} />
                  )}
                  {obj.kind !== 'Label' && obj.kind !== 'Construction' && (
                    <>
                      <div className="graph-field">
                        <label htmlFor="graph-formula">
                          <FunctionSquare size={12} aria-hidden="true" />
                          <span>
                            {obj?.kind === 'Polar'
                              ? 'r(t) ='
                              : obj?.kind === 'Implicit'
                                ? mode === '3D'
                                  ? 'Equation (x, y, z)'
                                  : 'Equation (x, y)'
                                : obj?.kind === 'Parametric'
                                  ? mode === '2D'
                                    ? 'x(t); y(t)'
                                    : 'x(t); y(t); z(t) or x(u,v); y(u,v); z(u,v)'
                                  : isPlot
                                    ? mode === '2D'
                                      ? 'y ='
                                      : 'z ='
                                  : templates[obj.kind][1] +
                                    (obj.kind === 'Point' ||
                                      obj.kind === 'Dependent Point' ||
                                      ['Line', 'Segment', 'Vector'].includes(obj.kind)
                                      ? mode === '2D'
                                        ? ' (x, y)'
                                        : ' (x, y, z)'
                                      : '')}
                          </span>
                        </label>
                        <div className="graph-math-input-wrap">
                        <input
                          type="text"
                          id="graph-formula"
                          spellCheck={false}
                          maxLength={obj.kind === 'Data' ? 2000 : 1000}
                          value={obj.formula}
                          onChange={(e) => edit({ formula: e.target.value })}
                        />
                        <button
                          type="button"
                          className={`graph-kb-trigger${keyboardTarget?.input.id === 'graph-formula' ? ' is-active' : ''}`}
                          aria-label="Open math keyboard for formula"
                          title="Math keyboard"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() =>
                            openMathKeyboardFor(
                              'graph-formula',
                              `${obj.name || obj.kind} · Formula`,
                            )
                          }
                        >
                          <Keyboard size={14} aria-hidden="true" />
                        </button>
                      </div>
                      </div>
                      {obj.kind === 'Data' &&
                        (() => {
                          const dimCount = mode === '3D' ? 3 : 2;
                          const rows = obj.formula
                            .split(';')
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .map((row) => {
                              const cols = row.split(',').map((c) => c.trim());
                              while (cols.length < dimCount) cols.push('0');
                              return cols.slice(0, dimCount);
                            });
                          const syncRows = (next: string[][]) =>
                            edit({ formula: next.map((r) => r.join(', ')).join('; ') });
                          return (
                            <div className={`graph-data-table${mode === '3D' ? ' is-3d' : ''}`}>
                              <div className="graph-data-head">
                                <span>x</span>
                                <span>y</span>
                                {mode === '3D' && <span>z</span>}
                                <span />
                              </div>
                              {rows.map((row, rIdx) => (
                                <div className="graph-data-row" key={rIdx}>
                                  {row.map((cell, cIdx) => (
                                    <input
                                      key={cIdx}
                                      type="text"
                                      aria-label={`Point ${rIdx + 1} ${['x', 'y', 'z'][cIdx]}`}
                                      value={cell}
                                      onChange={(e) => {
                                        const next = rows.map((r) => [...r]);
                                        next[rIdx][cIdx] = e.target.value;
                                        syncRows(next);
                                      }}
                                    />
                                  ))}
                                  <button
                                    type="button"
                                    className="graph-data-del"
                                    aria-label={`Remove point ${rIdx + 1}`}
                                    disabled={rows.length <= 1}
                                    onClick={() => syncRows(rows.filter((_, idx) => idx !== rIdx))}
                                  >
                                    ×
                                  </button>
                                </div>
                              ))}
                              <button
                                type="button"
                                className="graph-data-add"
                                onClick={() => {
                                  const last = rows[rows.length - 1];
                                  const nextX = last ? String((Number(last[0]) || 0) + 1) : '0';
                                  const newRow = mode === '3D' ? [nextX, '0', '0'] : [nextX, '0'];
                                  syncRows([...rows, newRow]);
                                }}
                              >
                                + Add point
                              </button>
                            </div>
                          );
                        })()}
                      {obj.kind === 'Region' &&
                        (() => {
                          const [idsPart, seedPart] = obj.formula.split('|');
                          const pids = (idsPart || '').split(',').filter(Boolean);
                          const [sx, sy] = (seedPart || '').split(',').map(Number);
                          const axisX = createVirtualAxis('x');
                          const axisY = createVirtualAxis('y');
                          const parents = pids
                            .map((id) =>
                              id === '__axis_x__'
                                ? axisX
                                : id === '__axis_y__'
                                  ? axisY
                                  : objects.find((x) => x.id === id),
                            )
                            .filter((x): x is GraphObject => !!x);
                          const res =
                            parents.length === pids.length && Number.isFinite(sx) && Number.isFinite(sy)
                              ? solveBoundedRegion(
                                  parents,
                                  [sx, sy],
                                  objects,
                                  constants,
                                  customFns,
                                  v.x - frame.xSpan / 2,
                                  v.x + frame.xSpan / 2,
                                  v.y - frame.ySpan / 2,
                                  v.y + frame.ySpan / 2,
                                  obj.labelFlags,
                                )
                              : null;
                          const idx = objects.findIndex((x) => x.id === obj.id);
                          const moveLayer = (dir: -1 | 1) => {
                            const nextIdx = idx + dir;
                            if (nextIdx < 0 || nextIdx >= objects.length) return;
                            const next = [...objects];
                            [next[idx], next[nextIdx]] = [next[nextIdx], next[idx]];
                            change({ objects: next });
                          };
                          const qMask = res?.quadrants || obj.labelFlags || 15;
                          const qList = (
                            [
                              [1, '1st (Q1)'],
                              [2, '2nd (Q2)'],
                              [4, '3rd (Q3)'],
                              [8, '4th (Q4)'],
                            ] as const
                          ).filter(([bit]) => (qMask & bit) !== 0);
                          return (
                            <div className="graph-segment-metrics">
                              <div>
                                <strong>Area:</strong>{' '}
                                {res && res.status === 'ok'
                                  ? `${Number(res.area.toFixed(4))} sq units (${res.exact ? 'exact' : 'numerical approx.'})`
                                  : res?.status === 'unbounded'
                                    ? 'Unbounded / infinite'
                                    : 'Undefined (no enclosed region)'}
                              </div>
                              <div>
                                <strong>Parents:</strong>{' '}
                                {pids
                                  .map((id) =>
                                    id === '__axis_x__'
                                      ? 'x-axis'
                                      : id === '__axis_y__'
                                        ? 'y-axis'
                                        : objects.find((x) => x.id === id)?.name || '(deleted)',
                                  )
                                  .join(', ')}
                              </div>
                              {qList.length > 1 && (
                                <div className="graph-row" style={{ marginTop: '0.25rem' }}>
                                  <strong style={{ marginRight: '0.25rem' }}>Quadrant:</strong>
                                  <button
                                    type="button"
                                    aria-pressed={!obj.labelFlags || obj.labelFlags === 15}
                                    onClick={() => edit({ labelFlags: 0 })}
                                  >
                                    All
                                  </button>
                                  {qList.map(([bit, label]) => (
                                    <button
                                      key={bit}
                                      type="button"
                                      aria-pressed={obj.labelFlags === bit}
                                      onClick={() => edit({ labelFlags: bit })}
                                    >
                                      {label}
                                    </button>
                                  ))}
                                </div>
                              )}
                              <div className="graph-row" style={{ marginTop: '0.25rem' }}>
                                <button type="button" disabled={idx <= 0} onClick={() => moveLayer(-1)}>
                                  Move Back
                                </button>
                                <button
                                  type="button"
                                  disabled={idx < 0 || idx >= objects.length - 1}
                                  onClick={() => moveLayer(1)}
                                >
                                  Move Forward
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                      {obj.kind === 'Segment' &&
                        (() => {
                          const segConstants = {
                            ...Object.fromEntries(Object.entries(sliders).map(([k, s]) => [k, s.value])),
                            pi: Math.PI,
                            e: Math.E,
                          };
                          let coords: number[] | null = null;
                          try {
                            coords = resolveLinearCoords(
                              obj,
                              objects,
                              segConstants,
                              {},
                              v.x - frame.xSpan / 2,
                              v.x + frame.xSpan / 2,
                            );
                          } catch {
                            coords = null;
                          }
                          const parts = obj.formula.split(';').map((s) => s.trim());
                          const pA = objects.find((x) => x.id === parts[0]);
                          const pB = objects.find((x) => x.id === parts[1]);
                          const dx = coords ? coords[2] - coords[0] : NaN;
                          const dy = coords ? coords[3] - coords[1] : NaN;
                          const length = coords
                            ? mode === '3D'
                              ? Math.hypot(coords[3] - coords[0], coords[4] - coords[1], coords[5] - coords[2])
                              : Math.hypot(dx, dy)
                            : NaN;
                          const slope =
                            coords && mode === '2D'
                              ? Math.abs(dx) < 1e-9
                                ? 'Undefined (vertical)'
                                : Number((dy / dx).toFixed(4))
                              : null;
                          return (
                            <div className="graph-segment-metrics">
                              <div>
                                <strong>Endpoints:</strong>{' '}
                                {pA && pB
                                  ? `${pA.name} \u2192 ${pB.name}`
                                  : coords
                                    ? mode === '2D'
                                      ? `(${Number(coords[0].toFixed(3))}, ${Number(coords[1].toFixed(3))}) \u2192 (${Number(coords[2].toFixed(3))}, ${Number(coords[3].toFixed(3))})`
                                      : '3D Endpoints'
                                    : 'Undefined'}
                              </div>
                              <div>
                                <strong>Length:</strong>{' '}
                                {Number.isFinite(length) ? Number(length.toFixed(4)) : 'Undefined'}
                              </div>
                              {slope !== null && (
                                <div>
                                  <strong>Slope:</strong> {slope}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      {isPlot && (
                        <>
                          <div className="graph-field">
                            <label htmlFor="graph-domain">
                              <Maximize2 size={12} aria-hidden="true" />
                              <span>
                                {obj.kind === 'Implicit'
                                  ? 'Bounds (xMin, xMax, yMin, yMax, zMin, zMax)'
                                  : templates[obj.kind][1]}
                              </span>
                            </label>
                            <div className="graph-math-input-wrap">
                              <input
                                type="text"
                                id="graph-domain"
                                maxLength={256}
                                placeholder={
                                  obj.kind === 'Function'
                                    ? 'Full view'
                                    : obj.kind === 'Surface'
                                      ? 'Enter four bounds'
                                      : obj.kind === 'Implicit'
                                        ? '-4, 4, -4, 4, -4, 4'
                                        : '0, 2*pi'
                                }
                                value={obj.domain}
                                onChange={(e) => edit({ domain: e.target.value })}
                              />
                              <button
                                type="button"
                                className={`graph-kb-trigger${keyboardTarget?.input.id === 'graph-domain' ? ' is-active' : ''}`}
                                aria-label="Open math keyboard for bounds"
                                title="Math keyboard"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() =>
                                  openMathKeyboardFor(
                                    'graph-domain',
                                    `${obj.name || obj.kind} · Bounds`,
                                  )
                                }
                              >
                                <Keyboard size={14} aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                          <details className="worksheet-help">
                            <summary>Formula help</summary>Use *, /, ^, pi, e, sin, cos, tan, asin, acos,
                            atan, ln, log, exp, sqrt, abs, round, floor and ceil. Angles use radians. Try if(x
                            &lt; 0, -x, x^2). Use slider names in formulas or coordinates.
                          </details>
                        </>
                      )}
                    </>
                  )}
                  {errors.has(obj.id) && (
                    <p role="alert" className="worksheet-error">
                      {errors.get(obj.id)}
                    </p>
                  )}
                  {obj.kind !== 'Label' && (
                    <div className="graph-style">
                      <label>
                        <span className="graph-mini-label">
                          <Palette size={12} aria-hidden="true" />
                          Color
                        </span>
                        <input
                          type="color"
                          value={obj.color}
                          onChange={(e) => edit({ color: e.target.value })}
                        />
                      </label>
                      <label>
                        <span className="graph-mini-label">
                          <Minus size={12} aria-hidden="true" />
                          Width ({obj.width})
                        </span>
                        <input
                          type="range"
                          min="1"
                          max="8"
                          value={obj.width}
                          onChange={(e) => edit({ width: +e.target.value })}
                        />
                      </label>
                      <label>
                        <span className="graph-mini-label">
                          <Blend size={12} aria-hidden="true" />
                          Opacity ({obj.opacity}%)
                        </span>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={obj.opacity}
                          onChange={(e) => edit({ opacity: +e.target.value })}
                        />
                      </label>
                    </div>
                  )}
                  <ObjectStyle obj={obj} edit={edit} mode={mode} />
                </fieldset>
                <div className="graph-check-row">
                  {(['dash', 'label', 'locked'] as const).map((k, i) =>
                    obj.kind === 'Label' && k !== 'locked' ? null : (
                      <label className="worksheet-check" key={k}>
                        <input
                          type="checkbox"
                          checked={obj[k]}
                          disabled={obj.locked && k !== 'locked'}
                          onChange={() => edit({ [k]: !obj[k] })}
                        />
                        {['Dashed', 'Label', 'Lock'][i]}
                      </label>
                    ),
                  )}
                </div>
                {obj.label && <LabelEditor key={obj.id} obj={obj} edit={edit} />}
                {mode === '2D' && geometry.read(obj.id).value?.kind === 'point' && (
                  <div className="graph-row graph-actions">
                    <button type="button" aria-pressed={traceId === obj.id} onClick={() => {
                      setTrace([]);
                      setTraceId(traceId === obj.id ? '' : obj.id);
                    }}>Trace point</button>
                    {editedConstruction?.operation === 'Point on object' && <button type="button" onClick={animateSelectedPoint} disabled={obj.locked}>
                      {pointAnimation?.id === obj.id ? 'Stop animation' : 'Animate point'}
                    </button>}
                  </div>
                )}
                <div className="graph-actions">
                  <button type="button" title="Send backward" disabled={objects[0] === obj || obj.locked} onClick={() => reorderObject(-1)}>
                    <ArrowDown size={13} aria-hidden="true" />
                    <span>Back</span>
                  </button>
                  <button type="button" title="Bring forward" disabled={objects.at(-1) === obj || obj.locked} onClick={() => reorderObject(1)}>
                    <ArrowUp size={13} aria-hidden="true" />
                    <span>Forward</span>
                  </button>
                  <button
                    type="button"
                    title="Duplicate object"
                    disabled={objects.length >= objectLimit}
                    onClick={() => {
                      const copy = {
                        ...obj,
                        id: crypto.randomUUID(),
                        locked: false,
                        name: obj.name.slice(0, 55) + ' copy',
                      };
                      change({ objects: [...objects, copy] });
                      setEditing(null);
                      select(copy.id);
                    }}
                  >
                    <Copy size={13} aria-hidden="true" />
                    <span>Copy</span>
                  </button>
                  <button
                    type="button"
                    className="is-danger"
                    title="Remove object"
                    disabled={obj.locked}
                    onClick={() => {
                      setEditing(null);
                      const affected = dependentIds(obj.id, objects);
                      const removeAll = affected.size > 1 &&
                        window.confirm('Also remove ' + (affected.size - 1) + ' dependent objects? Choose Cancel to keep them undefined.');
                      change({ objects: objects.filter((o) => o.id !== obj.id && (!removeAll || !affected.has(o.id))) });
                    }}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            )}
            <div className="worksheet-section-bar graph-sliders">
              <h2>Sliders</h2>
              {nextSlider && (
                <button
                  type="button"
                  className="graph-icon-btn is-primary"
                  title={`Add slider ${nextSlider}`}
                  aria-label={`Add slider ${nextSlider}`}
                  onClick={() => change({ sliders: { ...sliders, [nextSlider]: { ...slider } } })}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                </button>
              )}
            </div>
            {Object.entries(sliders).map(([k, s]) => (
              <div key={k}>
                <div className="graph-row graph-slider">
                  <strong>
                    {k} = {s.value}
                  </strong>
                  <input
                    aria-label={k}
                    type="range"
                    {...s}
                    onChange={(e) =>
                      change({ sliders: { ...sliders, [k]: { ...s, value: +e.target.value } } })
                    }
                  />
                  <button
                    onClick={() => {
                      if (play === k) setPlay('');
                      else {
                        commit(project);
                        setPlay(k);
                      }
                    }}
                  >
                    {play === k ? 'Pause' : 'Play'}
                  </button>
                </div>
                <details>
                  <summary>Name, range and step</summary>
                  <form
                    className="graph-style graph-slider-form"
                    key={[k, s.min, s.max, s.step].join()}
                    onChange={() => setDirtySliders((prev) => (prev[k] ? prev : { ...prev, [k]: true }))}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      const nextName = String(data.get('name') || '').trim();
                      if (!isValidSliderName(nextName)) {
                        return setMessage('Use a valid slider name (e.g. a, u, k, r — not x, y, z, t, pi, or e).');
                      }
                      if (nextName !== k && sliders[nextName]) {
                        return setMessage(`Slider "${nextName}" already exists.`);
                      }
                      const min = Number(data.get('min')),
                        max = Number(data.get('max')),
                        step = Number(data.get('step'));
                      if (!(min < max && step > 0 && step <= max - min && Number.isFinite(max - min)))
                        return setMessage('Check the slider bounds and step.');
                      const nextSliders: Record<string, typeof s> = {};
                      const clampedVal = Math.min(max, Math.max(min, s.value));
                      for (const [key, val] of Object.entries(sliders)) {
                        if (key === k) nextSliders[nextName] = { min, max, step, value: clampedVal };
                        else nextSliders[key] = val;
                      }
                      change({ sliders: nextSliders });
                      if (play === k) setPlay(nextName);
                      setDirtySliders((prev) => ({ ...prev, [k]: false, [nextName]: false }));
                    }}
                  >
                    <label>
                      name
                      <input type="text" name="name" maxLength={16} defaultValue={k} required />
                    </label>
                    {(['min', 'max', 'step'] as const).map((n) => (
                      <label key={n}>
                        {n}
                        <input name={n} type="number" step="any" required defaultValue={s[n]} />
                      </label>
                    ))}
                    <div className="graph-slider-actions">
                      {dirtySliders[k] && (
                        <button type="submit" className="graph-icon-btn is-primary" title="Apply slider changes" aria-label="Apply slider changes">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                        </button>
                      )}
                      <button
                        type="button"
                        className="graph-icon-btn is-danger"
                        title="Remove slider"
                        aria-label="Remove slider"
                        onClick={() => {
                          const next = { ...sliders };
                          delete next[k];
                          change({ sliders: next });
                        }}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14Z" />
                        </svg>
                      </button>
                    </div>
                  </form>
                </details>
              </div>
            ))}
              </>
            )}
          </section>
          <section ref={graphPane} className="worksheet-card graph-preview">
            <div className="graph-row graph-bar">
              <button
                ref={hamburgerRef}
                type="button"
                className={`graph-hamburger${mobileObjectsOpen ? ' is-open' : ''}`}
                aria-label={mobileObjectsOpen ? 'Close objects panel' : 'Open objects panel'}
                aria-expanded={mobileObjectsOpen}
                onClick={() => setMobileObjectsOpen((prev) => !prev)}
              >
                <span />
                <span />
                <span />
              </button>
              <div
                className={`graph-mode-toggle${dynamicsOpen ? ' is-dynamics' : mode === '3D' ? ' is-3d' : ''}`}
                role="tablist"
                aria-label="Graph mode"
              >
                {(['2D', '3D'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={!dynamicsOpen && mode === m}
                    className={!dynamicsOpen && mode === m ? 'is-active' : ''}
                    onClick={() => {
                      setDynamicsOpen(false);
                      activateTool(null);
                      setTool3D(null);
                      commit({ ...project, mode: m });
                      selectMany([]);
                      select('');
                    }}
                  >
                    {m}
                  </button>
                ))}
                <button
                  type="button"
                  role="tab"
                  aria-selected={dynamicsOpen}
                  className={dynamicsOpen ? 'is-active' : ''}
                  title="Dynamical Systems"
                  aria-label="Dynamical Systems"
                  onClick={() => {
                    activateTool(null);
                    setTool3D(null);
                    setDynamicsOpen(true);
                  }}
                >
                  <Orbit size={16} aria-hidden="true" />
                </button>
              </div>
              <span />
              <div className="graph-tools-wrap" ref={toolsRef}>
                <button
                  type="button"
                  className="graph-gear"
                  title={
                    dynamicsOpen
                      ? 'Dynamical Systems tools'
                      : mode === '3D'
                        ? tool3D
                          ? `Tools: ${tool3D.tool.name}`
                          : '3D tools'
                        : activeToolLabel
                          ? `Tools: ${activeToolLabel}`
                          : 'Geometry tools'
                  }
                  aria-label={
                    dynamicsOpen
                      ? 'Dynamical Systems tools'
                      : mode === '3D'
                        ? '3D tools'
                        : activeToolLabel
                          ? `Tools: ${activeToolLabel}`
                          : 'Geometry tools'
                  }
                  aria-expanded={toolsOpen}
                  aria-pressed={mode === '3D' ? tool3D !== null : activeToolLabel !== null}
                  onClick={() => {
                    setToolSearch('');
                    setToolsOpen((prev) => !prev);
                  }}
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="3" width="7" height="7" rx="1.5" />
                    <rect x="14" y="3" width="7" height="7" rx="1.5" />
                    <rect x="3" y="14" width="7" height="7" rx="1.5" />
                    <rect x="14" y="14" width="7" height="7" rx="1.5" />
                  </svg>
                </button>
                {toolsOpen && dynamicsOpen && (
                  <div className="graph-tools-card" role="menu" aria-label="Dynamical Systems tools">
                    <div className="graph-tools-search">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="11" cy="11" r="8" />
                        <line x1="21" y1="21" x2="16.65" y2="16.65" />
                      </svg>
                      <input
                        type="search"
                        value={toolSearch}
                        onChange={(e) => setToolSearch(e.target.value)}
                        placeholder="Search dynamical tools..."
                        aria-label="Search dynamical tools"
                        autoFocus
                      />
                    </div>
                    {(() => {
                      const q = toolSearch.trim().toLowerCase();
                      const dynTools = [
                        {
                          category: 'Views',
                          items: [
                            { name: 'Phase Space', active: dyn.subView === 'phase', icon: <Sparkles size={15} />, onClick: () => dyn.setSubView('phase') },
                            { name: 'Time Series', active: dyn.subView === 'timeseries', icon: <Activity size={15} />, onClick: () => dyn.setSubView('timeseries') },
                            ...(dyn.kind === 'map'
                              ? [{ name: 'Cobweb / Map', active: dyn.subView === 'cobweb', icon: <ArrowLeftRight size={15} />, onClick: () => dyn.setSubView('cobweb') }]
                              : []),
                            { name: 'Bifurcation', active: dyn.subView === 'bifurcation', icon: <GitBranch size={15} />, onClick: () => dyn.runBifurcation() },
                            ...(dyn.kind === 'ode'
                              ? [
                                  { name: 'Basin', active: dyn.subView === 'basin', icon: <Grid size={15} />, onClick: () => dyn.runBasin() },
                                  { name: 'Recurrence', active: dyn.subView === 'recurrence', icon: <Grid size={15} />, onClick: () => dyn.runRecurrence() },
                                ]
                              : []),
                            { name: 'Diagnostics', active: dyn.subView === 'diagnostics', icon: <Target size={15} />, onClick: () => dyn.setSubView('diagnostics') },
                          ],
                        },
                        ...(dyn.kind === 'ode'
                          ? [
                              {
                                category: 'Analyzers & Overlays',
                                items: [
                                  { name: 'Vector Field', active: dyn.showVectorField, icon: <Wind size={15} />, onClick: () => dyn.toggleVectorField() },
                                  { name: 'Manifolds', active: dyn.manifolds.length > 0, icon: <GitBranch size={15} />, onClick: () => dyn.runManifolds() },
                                  { name: 'Lyapunov', active: Boolean(dyn.lyapunov), icon: <Activity size={15} />, onClick: () => dyn.runLyapunov() },
                                  { name: 'Equilibria', active: dyn.equilibria.length > 0, icon: <Target size={15} />, onClick: () => dyn.runEquilibria() },
                                  { name: 'Dim & FFT', active: Boolean(dyn.dimensions), icon: <Sparkles size={15} />, onClick: () => dyn.runDimensions() },
                                ],
                              },
                            ]
                          : []),
                      ]
                        .map((g) => ({
                          ...g,
                          items: g.items.filter(
                            (it) => !q || it.name.toLowerCase().includes(q) || g.category.toLowerCase().includes(q),
                          ),
                        }))
                        .filter((g) => g.items.length > 0);

                      if (!dynTools.length) {
                        return <p className="graph-tools-empty">No matching tools found.</p>;
                      }
                      return dynTools.map(({ category, items }) => (
                        <div key={category} className="graph-tools-group">
                          <div className="graph-tools-cat">{category}</div>
                          <div className="graph-tools-grid">
                            {items.map((item) => (
                              <button
                                key={item.name}
                                type="button"
                                role="menuitem"
                                className={`graph-tool-tile${item.active ? ' is-active' : ''}`}
                                onClick={() => {
                                  item.onClick();
                                  setToolsOpen(false);
                                }}
                              >
                                <span className="graph-tool-icon">{item.icon}</span>
                                <span className="graph-tool-label">{item.name}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                )}
                {toolsOpen && !dynamicsOpen && mode === '3D' && (
                  <div className="graph-tools-card" role="menu" aria-label="3D tools">
                    <div className="graph-tools-search">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="11" cy="11" r="8" />
                        <line x1="21" y1="21" x2="16.65" y2="16.65" />
                      </svg>
                      <input
                        type="search"
                        value={toolSearch}
                        onChange={(e) => setToolSearch(e.target.value)}
                        placeholder="Search 3D tools..."
                        aria-label="Search 3D tools"
                        autoFocus
                      />
                    </div>
                    {(() => {
                      const q = toolSearch.trim().toLowerCase();
                      const groups = TOOL_CATEGORIES_3D.map((category) => ({
                        category,
                        items: TOOLS_3D.filter(
                          (t) =>
                            t.category === category &&
                            (!q || t.name.toLowerCase().includes(q) || category.toLowerCase().includes(q)),
                        ),
                      })).filter((g) => g.items.length > 0);

                      if (!groups.length) {
                        return <p className="graph-tools-empty">No matching tools found.</p>;
                      }
                      return groups.map(({ category, items }) => (
                        <div key={category} className="graph-tools-group">
                          <div className="graph-tools-cat">{category}</div>
                          <div className="graph-tools-grid">
                            {items.map((t) => (
                              <button
                                key={t.name}
                                type="button"
                                role="menuitem"
                                className={`graph-tool-tile${tool3D?.tool.name === t.name ? ' is-active' : ''}`}
                                onClick={() => {
                                  setToolsOpen(false);
                                  setConstructionError('');
                                  setConstructionInfoOpen(false);
                                  setTool3D({
                                    tool: t,
                                    inputs: t.inputs.map(() => ''),
                                    params: (t.params ?? []).map((p) => p.defaultValue),
                                  });
                                }}
                              >
                                <span className="graph-tool-icon">
                                  <ToolIcon name={t.name} category={category} />
                                </span>
                                <span className="graph-tool-label">{t.name}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                )}
                {toolsOpen && !dynamicsOpen && mode === '2D' && (
                    <div className="graph-tools-card" role="menu" aria-label="Geometry tools">
                      <div className="graph-tools-search">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <circle cx="11" cy="11" r="8" />
                          <line x1="21" y1="21" x2="16.65" y2="16.65" />
                        </svg>
                        <input
                          type="search"
                          value={toolSearch}
                          onChange={(e) => setToolSearch(e.target.value)}
                          placeholder="Search tools..."
                          aria-label="Search geometry tools"
                          autoFocus
                        />
                      </div>
                      {(() => {
                        const q = toolSearch.trim().toLowerCase();
                        const match = (name: string, cat: string) =>
                          !q || name.toLowerCase().includes(q) || cat.toLowerCase().includes(q);
                        const groups = toolCategories
                          .map((category) => {
                            const specials: Array<{ name: string; active: boolean; onClick: () => void }> = [];
                            if (category === 'Points') {
                              if (match('Free point', category)) {
                                specials.push({
                                  name: 'Free point',
                                  active: freePointMode,
                                  onClick: () => {
                                    activateTool(null);
                                    setFreePointMode(true);
                                  },
                                });
                              }
                              if (match('Midpoint', category)) {
                                specials.push({
                                  name: 'Midpoint',
                                  active: midpointMode,
                                  onClick: () => activateTool('midpoint'),
                                });
                              }
                              if (match('Intersect', category)) {
                                specials.push({
                                  name: 'Intersect',
                                  active: intersectMode,
                                  onClick: () => activateTool('intersect'),
                                });
                              }
                            }
                            if (category === 'Lines' && match('Segment', category)) {
                              specials.push({
                                name: 'Segment',
                                active: segmentMode,
                                onClick: () => activateTool('segment'),
                              });
                            }
                            if (category === 'Regions' && match('Shade Region', category)) {
                              specials.push({
                                name: 'Shade Region',
                                active: regionMode,
                                onClick: () => activateTool('region'),
                              });
                            }
                            const catTools = Object.keys(tools).filter(
                              (name) => tools[name].category === category && match(name, category),
                            );
                            return { category, specials, catTools };
                          })
                          .filter((g) => g.specials.length > 0 || g.catTools.length > 0);

                        if (!groups.length) {
                          return <p className="graph-tools-empty">No matching tools found.</p>;
                        }
                        return groups.map(({ category, specials, catTools }) => (
                          <div key={category} className="graph-tools-group">
                            <div className="graph-tools-cat">{category}</div>
                            <div className="graph-tools-grid">
                              {specials.map((sp) => (
                                <button
                                  key={sp.name}
                                  type="button"
                                  role="menuitem"
                                  className={`graph-tool-tile${sp.active ? ' is-active' : ''}`}
                                  onClick={sp.onClick}
                                >
                                  <ToolIcon name={sp.name} category={category} />
                                  <span>{sp.name}</span>
                                </button>
                              ))}
                              {catTools.map((name) => {
                                const tool = tools[name];
                                return (
                                  <button
                                    key={name}
                                    type="button"
                                    role="menuitem"
                                    className="graph-tool-tile"
                                    onClick={() => {
                                      activateTool(null);
                                      setConstruction({
                                        operation: name,
                                        inputs: tool.inputs.map(() => ''),
                                        parameters: tool.parameters.map(([, value]) => value),
                                      });
                                      setConstructionInfoOpen(false);
                                    }}
                                  >
                                    <ToolIcon name={name} category={category} />
                                    <span>{name}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  )}
                </div>
              {midpointMode && mode === '2D' && (
                <small className="graph-intersect-hint">
                  {midpointFirstId
                    ? 'Select second point (Esc to cancel)'
                    : 'Click a segment or 2 points (Esc to cancel)'}
                </small>
              )}
              {regionMode && mode === '2D' && (
                <>
                  <label className="worksheet-check" style={{ marginTop: 0 }}>
                    <input
                      type="checkbox"
                      checked={regionManual}
                      onChange={() => {
                        setRegionManual((m) => !m);
                        setRegionBoundaryIds([]);
                        setHoverRegion(null);
                      }}
                    />
                    Manual boundaries
                  </label>
                  <small className="graph-intersect-hint">
                    {regionFeedback ||
                      (regionManual
                        ? `Selected ${regionBoundaryIds.length} boundaries — click inside region (Esc to cancel)`
                        : 'Hover & click inside an enclosed region (Esc to cancel)')}
                  </small>
                </>
              )}
              {segmentMode && mode === '2D' && (
                <small className="graph-intersect-hint">
                  {segmentFirstId
                    ? 'Click second endpoint (Esc to cancel)'
                    : 'Click first endpoint or empty space (Esc to cancel)'}
                </small>
              )}
              {intersectMode && mode === '2D' && (
                <small className="graph-intersect-hint">
                  {intersectFirstId
                    ? 'Select second object...'
                    : 'Click an intersection or select 2 objects'}
                </small>
              )}
              {mode === '2D' && <>
                <button
                  type="button"
                  className="graph-gear"
                  title="Box select"
                  aria-label="Box select"
                  aria-pressed={boxMode}
                  onClick={() => { activateTool(null); setBoxMode(!boxMode); }}
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="4" y="4" width="16" height="16" rx="2" strokeDasharray="3 3" />
                    <path d="M9 9h6v6H9z" fill="currentColor" fillOpacity="0.18" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="graph-gear"
                  title="Fit objects"
                  aria-label="Fit objects"
                  onClick={fitObjects}
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="15 3 21 3 21 9" />
                    <polyline points="9 21 3 21 3 15" />
                    <line x1="21" y1="3" x2="14" y2="10" />
                    <line x1="3" y1="21" x2="10" y2="14" />
                  </svg>
                </button>
                <button type="button" aria-pressed={v.snapGeometry} onClick={() => camera({ snapGeometry: !v.snapGeometry })}>Snap to objects</button>
              </>}
              {mode === '3D' && (
                <CustomSelect
                  ariaLabel="Camera preset"
                  value=""
                  placeholder="Camera"
                  options={[
                    { value: '0,' + Math.PI / 2, label: 'Top' },
                    { value: '0,0', label: 'Front' },
                    { value: -Math.PI / 2 + ',0', label: 'Side' },
                    { value: Math.PI / 4 + ',' + Math.asin(1 / Math.sqrt(3)), label: 'Isometric' },
                  ]}
                  onChange={(val) => {
                    const [yaw, pitch] = val.split(',').map(Number);
                    camera({ yaw, pitch, x: 0, y: 0 });
                  }}
                />
              )}
              <button
                type="button"
                className="graph-gear"
                title={isFullscreen ? 'Exit full screen' : 'Full screen'}
                aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
                aria-pressed={isFullscreen}
                onClick={toggleFullscreen}
              >
                {isFullscreen ? (
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
                  </svg>
                ) : (
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                  </svg>
                )}
              </button>
              <button
                ref={gear}
                className="graph-gear"
                title="Graph settings and export"
                aria-label="Graph settings and export"
                aria-controls="graph-options"
                aria-expanded={settingsOpen}
                onClick={() => {
                  setEditing(null);
                  setSettingsOpen(!settingsOpen);
                }}
              >
                <GearIcon />
              </button>
            </div>
            {mode === '2D' && construction && (
              <form className="graph-construction-form" onSubmit={(e) => { e.preventDefault(); addConstruction(construction); }}>
                <div className="graph-construction-head">
                  <strong>{construction.operation}</strong>
                  <button
                    type="button"
                    className="graph-info-btn"
                    aria-label="How to use this tool"
                    title="How to use this tool"
                    aria-expanded={constructionInfoOpen}
                    onClick={() => setConstructionInfoOpen((prev) => !prev)}
                  >
                    i
                  </button>
                </div>
                {constructionInfoOpen && (() => {
                  const t = tools[construction.operation];
                  const inputDesc = t.inputs.length
                    ? `Select ${t.inputs.length} ${t.inputs.join(', ')} input${t.inputs.length > 1 ? 's' : ''}${t.more ? ` (plus optional extra ${t.more}s)` : ''} from the dropdowns or click directly on the graph.`
                    : '';
                  const paramDesc = t.parameters.length
                    ? `Enter ${t.parameters.map(([label]) => label).join(', ')}.`
                    : '';
                  return (
                    <p className="graph-construction-guide">
                      {[inputDesc, paramDesc, 'Click Construct to create the dependent object.'].filter(Boolean).join(' ')}
                    </p>
                  );
                })()}
                {tools[construction.operation].inputs.length > 0 && <small>Choose inputs below or pick objects on the graph.</small>}
                <GeometryToolForm definition={construction} objects={objects} resolve={geometry.read}
                  update={(definition) => { setConstruction(definition); setConstructionError(''); }} />
                {constructionError && <small role="alert" className="worksheet-error">{constructionError}</small>}
                <div className="graph-row">
                  <button type="submit" className="graph-construct-btn">Construct</button>
                  <button type="button" onClick={() => activateTool(null)}>Cancel</button>
                </div>
              </form>
            )}
            {mode === '3D' && tool3D && (
              <form
                className="graph-construction-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  try {
                    const selectedInputs = tool3D.tool.inputs.map((spec, idx) => {
                      const found = objects.find((o) => o.id === tool3D.inputs[idx]);
                      if (!found) throw Error(`Choose ${spec.label}.`);
                      return found;
                    });
                    const created = tool3D.tool.build(selectedInputs, tool3D.params, constants, objects.length);
                    if (objects.length + created.length > objectLimit) {
                      throw Error('Object limit reached.');
                    }
                    change({ objects: [...objects, ...created] });
                    select(created[0].id);
                    setConstructionError('');
                    setTool3D(null);
                  } catch (err) {
                    setConstructionError(err instanceof Error ? err.message : 'Could not construct 3D object.');
                  }
                }}
              >
                <div className="graph-construction-head">
                  <strong>{tool3D.tool.name}</strong>
                  <button
                    type="button"
                    className="graph-info-btn"
                    aria-label="How to use this tool"
                    title="How to use this tool"
                    aria-expanded={constructionInfoOpen}
                    onClick={() => setConstructionInfoOpen((prev) => !prev)}
                  >
                    i
                  </button>
                </div>
                {constructionInfoOpen && <p className="graph-construction-guide">{tool3D.tool.guide}</p>}
                <div className="graph-construction-fields">
                  {tool3D.tool.inputs.map((spec, idx) => {
                    const choices = objects.filter((o) => spec.accept.includes(o.kind as never));
                    return (
                      <label key={idx}>
                        {spec.label}
                        <CustomSelect
                          ariaLabel={spec.label}
                          placement="up"
                          value={tool3D.inputs[idx]}
                          placeholder={`Choose ${spec.label.toLowerCase()}`}
                          options={choices.map((c) => ({ value: c.id, label: c.name }))}
                          onChange={(val) => {
                            const next = [...tool3D.inputs];
                            next[idx] = val;
                            setTool3D({ ...tool3D, inputs: next });
                            setConstructionError('');
                          }}
                        />
                      </label>
                    );
                  })}
                  {(tool3D.tool.params ?? []).map((p, idx) => (
                    <label key={p.label} className="is-compact">
                      {p.label}
                      <input
                        type="text"
                        value={tool3D.params[idx] ?? p.defaultValue}
                        onChange={(e) => {
                          const next = [...tool3D.params];
                          next[idx] = e.target.value;
                          setTool3D({ ...tool3D, params: next });
                          setConstructionError('');
                        }}
                      />
                    </label>
                  ))}
                </div>
                {constructionError && <small role="alert" className="worksheet-error">{constructionError}</small>}
                <div className="graph-row">
                  <button type="submit" className="graph-construct-btn">Construct</button>
                  <button type="button" onClick={() => { setTool3D(null); setConstructionError(''); }}>Cancel</button>
                </div>
              </form>
            )}
            {mode === '2D' && freePointMode && <small className="graph-intersect-hint">Click the graph to place points. Press Esc to finish.</small>}
            {replay && <small className="graph-intersect-hint" aria-live="polite">History step {replay.step + 1} of {replay.frames.length}</small>}
            <div className="graph-stage" style={{ background: dynamicsOpen ? '#0c1629' : v.background }}>
              {dynamicsOpen && (
                <DynamicsViewport
                  kind={dyn.kind}
                  varNames={dyn.varNames}
                  projection={dyn.projection}
                  viewSettings={v}
                  odeMain={dyn.odeMain}
                  odeExtras={dyn.odeExtras}
                  odePerturbed={dyn.odePerturbed}
                  divergence={dyn.divergence}
                  mapResult={dyn.mapResult}
                  bifurcation={dyn.bifurcation}
                  lyapunov={dyn.lyapunov}
                  poincare={dyn.poincare}
                  equilibria={dyn.equilibria}
                  vectorField={dyn.vectorField}
                  manifolds={dyn.manifolds}
                  basin={dyn.basin}
                  dimensions={dyn.dimensions}
                  recurrence={dyn.recurrence}
                  poincareSection={{ varIdx: dyn.poincareVar, value: dyn.poincareVal }}
                  subView={dyn.subView}
                  computing={dyn.computing}
                  error={dyn.error}
                />
              )}
              {!dynamicsOpen && mode === '3D' && !replay && (
                <canvas
                  ref={glCanvas}
                  className="graph-gl-canvas"
                  width={frame.W}
                  height={frame.H}
                  aria-hidden="true"
                />
              )}
              <svg
                ref={svg}
                aria-label={mode + ' graph'}
                style={dynamicsOpen ? { visibility: 'hidden', pointerEvents: 'none' } : undefined}
                viewBox={[0, 0, replayScene?.frame.W ?? frame.W, replayScene?.frame.H ?? frame.H].join(' ')}
              fontFamily="Arial, sans-serif"
              fontSize="18"
              onPointerDown={(e) => {
                if (replay) return;
                if (mode === '2D' && boxMode && e.button === 0) {
                  const transform = e.currentTarget.getScreenCTM()?.inverse();
                  if (!transform) return;
                  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(transform);
                  const a: Point2 = [p.x, p.y];
                  boxStart.current = a;
                  setBox({ a, b: a });
                  e.currentTarget.setPointerCapture(e.pointerId);
                  return;
                }
                if (mode === '2D' && (construction || freePointMode)) {
                  if (e.button !== 0) return;
                  const inv = e.currentTarget.getScreenCTM()?.inverse();
                  if (!inv) return;
                  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(inv);
                  const world: Point2 = [v.x + (p.x - frame.W / 2) / plotScale, v.y - (p.y - frame.H / 2) / scaleY];
                  if (freePointMode) {
                    if (objects.length >= objectLimit) return;
                    const o = createObject('Point', '2D', objects.length);
                    if (v.snap) {
                      const snap = (n: number, step: number) => Math.round(n / step) * step;
                      if (v.polar) {
                        const angle = snap(Math.atan2(world[1], world[0]), Math.PI / 12);
                        const radius = snap(Math.hypot(...world), tick);
                        world[0] = radius * Math.cos(angle);
                        world[1] = radius * Math.sin(angle);
                      } else {
                        world[0] = snap(world[0], tick);
                        world[1] = snap(world[1], axes?.yGrid ?? tick);
                      }
                    }
                    o.formula = snapToObjects(world).map(round).join(', ');
                    change({ objects: [...objects, o] });
                    select(o.id);
                  } else if (construction) {
                    const target = (e.target as Element).closest('[data-object]')?.getAttribute('data-object');
                    const tool = tools[construction.operation];
                    const slot = construction.inputs.findIndex((id) => !id);
                    const type = slot === -1 ? tool.more : tool.inputs[slot] ?? tool.more;
                    const nearest = type === 'point' ? resolvedPoints
                      .map((point) => ({ id: point.id, distance: Math.hypot(point.screen[0] - p.x, point.screen[1] - p.y) }))
                      .filter((item) => item.distance <= 16).sort((a, b) => a.distance - b.distance)[0]?.id : undefined;
                    if (nearest || target) pickConstruction(nearest ?? target!);
                  }
                  return;
                }
                if (midpointMode && mode === '2D') {
                  const inv = e.currentTarget.getScreenCTM()?.inverse();
                  if (inv) {
                    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(inv);
                    let bestPt: (typeof resolvedPoints)[number] | undefined;
                    let bestDist = 16;
                    for (const rp of resolvedPoints) {
                      const dist = Math.hypot(rp.screen[0] - pt.x, rp.screen[1] - pt.y);
                      if (dist < bestDist) {
                        bestDist = dist;
                        bestPt = rp;
                      }
                    }
                    if (bestPt) {
                      handleMidpointPick(bestPt.id);
                      return;
                    }
                  }
                  const hitId = (e.target as Element).closest('[data-object]')?.getAttribute('data-object');
                  if (hitId) handleMidpointPick(hitId);
                  return;
                }
                if (regionMode && mode === '2D') {
                  const inv = e.currentTarget.getScreenCTM()?.inverse();
                  if (inv) {
                    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(inv);
                    const wx = v.x + (pt.x - frame.W / 2) / plotScale;
                    const wy = v.y - (pt.y - frame.H / 2) / scaleY;
                    const res = solveRegionAt(wx, wy);
                    if (!res || res.status !== 'ok' || !res.ringsWorld.length) {
                      setRegionFeedback(
                        res?.status === 'unbounded'
                          ? 'Region is unbounded or infinite.'
                          : 'No enclosed region found here.',
                      );
                      return;
                    }
                    if (objects.length >= objectLimit) return;
                    const reg = createObject('Region', '2D', objects.length);
                    reg.formula = `${res.parentIds.join(',')}|${round(wx)},${round(wy)}`;
                    reg.domain = [bounds.xMin, bounds.xMax, bounds.yMin, bounds.yMax].join(', ');
                    reg.fill = 25;
                    reg.width = 2;
                    reg.coordinates = true;
                    reg.label = true;
                    reg.name = `Region ${objects.filter((x) => x.kind === 'Region').length + 1}`;
                    change({ objects: [...objects, reg] });
                    select(reg.id);
                    setRegionMode(false);
                    setRegionBoundaryIds([]);
                    setHoverRegion(null);
                    setRegionFeedback('');
                  }
                  return;
                }
                if (segmentMode && mode === '2D') {
                  const inv = e.currentTarget.getScreenCTM()?.inverse();
                  if (inv) {
                    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(inv);
                    let bestPt: (typeof resolvedPoints)[number] | undefined;
                    let bestDist = 16;
                    for (const rp of resolvedPoints) {
                      const dist = Math.hypot(rp.screen[0] - pt.x, rp.screen[1] - pt.y);
                      if (dist < bestDist) {
                        bestDist = dist;
                        bestPt = rp;
                      }
                    }
                    if (bestPt) {
                      handleSegmentPick(bestPt.id);
                    } else {
                      const wx = v.x + (pt.x - frame.W / 2) / plotScale;
                      const wy = v.y - (pt.y - frame.H / 2) / scaleY;
                      handleSegmentPick(undefined, [wx, wy]);
                    }
                  }
                  return;
                }
                const id = (e.target as Element).closest('[data-object]')?.getAttribute('data-object');
                const o = objects.find((item) => item.id === id);
                if (intersectMode && mode === '2D') {
                  if (hoverIntersect) {
                    createIntersection(hoverIntersect.idA, hoverIntersect.idB, hoverIntersect.index);
                    return;
                  }
                  if (o && pickable(o.id)) {
                    handleIntersectPick(o.id);
                  }
                  return;
                }
                if (o) {
                  selectObject(o, e.ctrlKey || e.metaKey);
                  if (e.ctrlKey || e.metaKey) return;
                } else selectMany([]);
                const label = (e.target as Element).closest('[data-label]');
                if (label && o?.locked) return;
                const definition = definitionFor(o);
                const draggable = o && !o.locked && mode === '2D' && !e.shiftKey && (
                  (o.kind === 'Point' && o.formula.split(',').every((t) => Number.isFinite(Number(t)))) ||
                  (definition && ['Coordinate point', 'Point on object', 'Point in region', 'Segment with fixed length'].includes(definition.operation))
                );
                drag.current = {
                  x: e.clientX,
                  y: e.clientY,
                  view: v,
                  label:
                    label && o
                      ? {
                          object: o,
                          x: Number(label.getAttribute('data-x')),
                          y: Number(label.getAttribute('data-y')),
                        }
                      : undefined,
                  point: draggable ? o : undefined,
                  pan: e.shiftKey,
                  started: false,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerUp={(e) => {
                const a = boxStart.current, transform = e.currentTarget.getScreenCTM()?.inverse();
                if (!a || !transform) return;
                const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(transform);
                const ids = new Set(resolvedPoints.filter(({ screen: [x, y] }) =>
                  x >= Math.min(a[0], p.x) && x <= Math.max(a[0], p.x) &&
                  y >= Math.min(a[1], p.y) && y <= Math.max(a[1], p.y)).map(({ id }) => id));
                const enclosing = e.currentTarget.getBoundingClientRect();
                for (const shape of e.currentTarget.querySelectorAll<SVGGElement>('g[data-object]')) {
                  const id = shape.dataset.object;
                  if (!id || shape.hasAttribute('data-label')) continue;
                  const rect = shape.getBoundingClientRect();
                  if (!rect.width && !rect.height) continue;
                  const start = new DOMPoint(rect.left, rect.top).matrixTransform(transform);
                  const end = new DOMPoint(rect.right, rect.bottom).matrixTransform(transform);
                  if (rect.right >= enclosing.left && rect.left <= enclosing.right &&
                    start.x >= Math.min(a[0], p.x) && end.x <= Math.max(a[0], p.x) &&
                    start.y >= Math.min(a[1], p.y) && end.y <= Math.max(a[1], p.y)) ids.add(id);
                }
                selectMany([...ids]);
                select([...ids][0] ?? '');
                boxStart.current = undefined;
                setBox(undefined);
                setBoxMode(false);
              }}
              onLostPointerCapture={() => {
                drag.current = null;
                boxStart.current = undefined;
                setBox(undefined);
              }}
              onPointerLeave={() => {
                setHoverIntersect(null);
                setSegmentCursor(null);
                setHoverRegion(null);
              }}
              onPointerMove={(e) => {
                if (boxStart.current) {
                  const transform = e.currentTarget.getScreenCTM()?.inverse();
                  if (transform) {
                    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(transform);
                    setBox({ a: boxStart.current, b: [p.x, p.y] });
                  }
                  return;
                }
                const d = drag.current;
                if (!d) {
                  if (midpointMode && mode === '2D') {
                  const inv = e.currentTarget.getScreenCTM()?.inverse();
                  if (inv) {
                    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(inv);
                    let bestPt: (typeof resolvedPoints)[number] | undefined;
                    let bestDist = 16;
                    for (const rp of resolvedPoints) {
                      const dist = Math.hypot(rp.screen[0] - pt.x, rp.screen[1] - pt.y);
                      if (dist < bestDist) {
                        bestDist = dist;
                        bestPt = rp;
                      }
                    }
                    if (bestPt) {
                      handleMidpointPick(bestPt.id);
                      return;
                    }
                  }
                  const hitId = (e.target as Element).closest('[data-object]')?.getAttribute('data-object');
                  if (hitId) handleMidpointPick(hitId);
                  return;
                }
                if (regionMode && mode === '2D') {
                    const inv = e.currentTarget.getScreenCTM()?.inverse();
                    if (inv) {
                      const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(inv);
                      const wx = v.x + (pt.x - frame.W / 2) / plotScale;
                      const wy = v.y - (pt.y - frame.H / 2) / scaleY;
                      const res = solveRegionAt(wx, wy);
                      setHoverRegion(res && res.status === 'ok' ? { solved: res, seed: [wx, wy] } : null);
                      if (res && res.status === 'ok') setRegionFeedback('');
                    }
                    return;
                  }
                  if (segmentMode && mode === '2D') {
                    const inv = e.currentTarget.getScreenCTM()?.inverse();
                    if (inv) {
                      const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(inv);
                      setSegmentCursor([pt.x, pt.y]);
                    }
                    return;
                  }
                  if (intersectMode && mode === '2D') {
                    const inv = e.currentTarget.getScreenCTM()?.inverse();
                    if (inv) {
                      const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(inv);
                      const pxScale = frame.W / (e.currentTarget.clientWidth || frame.W);
                      let best: typeof hoverIntersect = null;
                      let bestDist = 24 * pxScale;
                      for (const c of candidateIntersections) {
                        const dist = Math.hypot(c.screen[0] - pt.x, c.screen[1] - pt.y);
                        if (dist < bestDist) {
                          bestDist = dist;
                          best = c;
                        }
                      }
                      setHoverIntersect(best);
                    }
                  }
                  return;
                }
                const scale = 1 / (e.currentTarget.getScreenCTM()?.a || 1);
                const dx = (e.clientX - d.x) * scale,
                  dy = (e.clientY - d.y) * scale;
                const a = d.view,
                  unit = 1 / plotScale;
                if (d.label) {
                  if (!d.started && Math.hypot(dx, dy) < 2) return;
                  const labelX = a.x + (clamp(d.label.x + dx, 0, frame.W - 12) - frame.W / 2) * unit;
                  const labelY = a.y - (clamp(d.label.y + dy, 12, frame.H - 4) - frame.H / 2) / scaleY;
                  edit({ placed: true, labelX, labelY }, d.label.object, !d.started);
                } else if (d.point) {
                  const definition = definitionFor(d.point);
                  const value = geometry.read(d.point.id).value;
                  const start = d.pointStart ?? (value?.kind === 'point' ? value.at : value?.kind === 'segment' ? value.b : undefined);
                  if (!start) return;
                  d.pointStart = start;
                  const [x, y] = start;
                  let px = x + dx * unit,
                    py = y - dy / scaleY;
                  if (v.snap) {
                    const snap = (n: number) => Math.round(n / tick) * tick;
                    if (v.polar) {
                      const angle = (Math.round((Math.atan2(py, px) * 12) / Math.PI) * Math.PI) / 12;
                      const radius = snap(Math.hypot(px, py));
                      px = radius * Math.cos(angle);
                      py = radius * Math.sin(angle);
                    } else {
                      px = snap(px);
                      const yStep = axes?.yGrid ?? tick;
                      py = Math.round(py / yStep) * yStep;
                    }
                  }
                  [px, py] = snapToObjects([px, py], d.point.id);
                  if (!definition || definition.operation === 'Coordinate point') {
                    try {
                      const solved = solveGeometryConstraints(objects, constants, customFns, bounds, { id: d.point.id, position: [px, py] });
                      if (solved) {
                        change({ objects: solved }, !d.started);
                        d.started = true;
                        return;
                      }
                    } catch (error) {
                      setMessage(error instanceof Error ? error.message : 'The constraints could not be applied.');
                      return;
                    }
                  }
                  if (definition) {
                    const parent = geometry.read(definition.inputs[0]).value;
                    const parameters = [...definition.parameters];
                    if (definition.operation === 'Point on object' && parent) {
                      parameters[0] = String(pathParameter(parent, [px, py]));
                    } else if (definition.operation === 'Segment with fixed length' && value?.kind === 'segment') {
                      parameters[1] = String(Math.atan2(py - value.a[1], px - value.a[0]) * 180 / Math.PI);
                    } else if (definition.operation === 'Point in region' && parent?.kind === 'circle' && parent.radius > 0) {
                      parameters[0] = String((px - parent.center[0]) / parent.radius);
                      parameters[1] = String((py - parent.center[1]) / parent.radius);
                    } else {
                      parameters[0] = String(round(px));
                      parameters[1] = String(round(py));
                    }
                    edit({ formula: JSON.stringify({ ...definition, parameters }) }, d.point, !d.started);
                  } else edit({ formula: [round(px), round(py)].join(', ') }, d.point, !d.started);
                } else if (mode === '2D' || d.pan)
                  camera(
                    { x: clamp(a.x - dx * unit, -1e6, 1e6), y: clamp(a.y + dy / scaleY, -1e6, 1e6) },
                    !d.started,
                  );
                else
                  camera(
                    { yaw: a.yaw - dx * 0.01, pitch: clamp(a.pitch + dy * 0.01, -1.57, 1.57) },
                    !d.started,
                  );
                d.started = true;
              }}
            >
              {replayScene?.content ?? content}
              {!replay && mode === '2D' && traceId && trace.length > 1 && <polyline
                points={trace.map(([x, y]) => [frame.W / 2 + (x - v.x) * plotScale, frame.H / 2 - (y - v.y) * scaleY].join(',')).join(' ')}
                fill="none" stroke={objects.find((o) => o.id === traceId)?.color ?? '#2860ce'} strokeWidth={1.5}
                strokeOpacity={0.65} pointerEvents="none" />}
              {box && <rect x={Math.min(box.a[0], box.b[0])} y={Math.min(box.a[1], box.b[1])}
                width={Math.abs(box.b[0] - box.a[0])} height={Math.abs(box.b[1] - box.a[1])}
                fill="#2860ce" fillOpacity={0.12} stroke="#2860ce" strokeDasharray="5 4" pointerEvents="none" />}
              {regionMode &&
                hoverRegion &&
                hoverRegion.solved.ringsWorld.length > 0 &&
                (() => {
                  const toScr = (p: [number, number]) => [
                    frame.W / 2 + (p[0] - v.x) * plotScale,
                    frame.H / 2 - (p[1] - v.y) * scaleY,
                  ];
                  const cScr = toScr(hoverRegion.solved.centroidWorld);
                  const renderPreviewClip = (shape: ClipShape, key: string, fill?: string, fillOpacity?: number) => {
                    if (shape.kind === 'circle') {
                      const c = toScr([shape.cx, shape.cy]);
                      return (
                        <ellipse
                          key={key}
                          cx={c[0]}
                          cy={c[1]}
                          rx={shape.r * plotScale}
                          ry={shape.r * scaleY}
                          fill={fill}
                          fillOpacity={fillOpacity}
                        />
                      );
                    }
                    if (shape.kind === 'polygon') {
                      return (
                        <polygon
                          key={key}
                          points={shape.pts.map((pt) => toScr(pt).map((n) => n.toFixed(2)).join(',')).join(' ')}
                          fill={fill}
                          fillOpacity={fillOpacity}
                        />
                      );
                    }
                    return (
                      <path
                        key={key}
                        d={shape.ringsWorld
                          .map((r) => 'M' + r.map((pt) => toScr(pt).map((n) => n.toFixed(2)).join(',')).join('L') + 'Z')
                          .join(' ')}
                        clipRule="evenodd"
                        fillRule="evenodd"
                        fill={fill}
                        fillOpacity={fillOpacity}
                      />
                    );
                  };
                  let previewNode: React.ReactNode;
                  const clips = hoverRegion.solved.clipShapes;
                  const excludes = hoverRegion.solved.excludeShapes ?? [];
                  if (clips && clips.length > 0) {
                    let inner: React.ReactNode = renderPreviewClip(clips[0], 'p-base', '#2860ce', 0.22);
                    for (let i = 1; i < clips.length; i++) {
                      inner = <g clipPath={`url(#preview-clip-${i})`}>{inner}</g>;
                    }
                    if (excludes.length > 0) {
                      inner = <g mask="url(#preview-mask)">{inner}</g>;
                    }
                    previewNode = (
                      <>
                        <defs>
                          {clips.slice(1).map((sh, i) => (
                            <clipPath key={i} id={`preview-clip-${i + 1}`} clipPathUnits="userSpaceOnUse">
                              {renderPreviewClip(sh, `pc-${i}`)}
                            </clipPath>
                          ))}
                          {excludes.length > 0 && (
                            <mask id="preview-mask" maskUnits="userSpaceOnUse">
                              <rect x={0} y={0} width={frame.W} height={frame.H} fill="#ffffff" />
                              {excludes.map((sh, i) => renderPreviewClip(sh, `pex-${i}`, '#000000', 1))}
                            </mask>
                          )}
                        </defs>
                        {inner}
                      </>
                    );
                  } else {
                    const d = hoverRegion.solved.ringsWorld
                      .map((ring) => {
                        const pts = ring.map(toScr);
                        return 'M' + pts.map((p) => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join('L') + 'Z';
                      })
                      .join(' ');
                    previewNode = (
                      <path
                        d={d}
                        fill="#2860ce"
                        fillRule="evenodd"
                        fillOpacity={0.22}
                        stroke="#2860ce"
                        strokeWidth={2}
                        strokeDasharray="6 4"
                      />
                    );
                  }
                  return (
                    <g pointerEvents="none">
                      {previewNode}
                      <text
                        x={cScr[0]}
                        y={cScr[1]}
                        textAnchor="middle"
                        fill="#15294b"
                        fontSize={13}
                        fontWeight={700}
                        stroke="#ffffff"
                        strokeWidth={3}
                        paintOrder="stroke"
                      >
                        {`Area: ${hoverRegion.solved.exact ? '' : '~'}${Number(hoverRegion.solved.area.toFixed(4))}`}
                      </text>
                    </g>
                  );
                })()}
              {segmentMode &&
                segmentFirstId &&
                (() => {
                  const first = resolvedPoints.find((rp) => rp.id === segmentFirstId)
                    ?? (pendingSegmentPoint ? {
                      screen: [frame.W / 2 + (pendingSegmentPoint.world[0] - v.x) * plotScale,
                        frame.H / 2 - (pendingSegmentPoint.world[1] - v.y) * scaleY],
                    } : undefined);
                  if (!first) return null;
                  return (
                    <g pointerEvents="none">
                      {segmentCursor && (
                        <line
                          x1={first.screen[0]}
                          y1={first.screen[1]}
                          x2={segmentCursor[0]}
                          y2={segmentCursor[1]}
                          stroke="#2860ce"
                          strokeWidth={2.5}
                          strokeDasharray="6 5"
                        />
                      )}
                      <circle
                        cx={first.screen[0]}
                        cy={first.screen[1]}
                        r={8}
                        fill="rgba(40, 96, 206, 0.2)"
                        stroke="#2860ce"
                        strokeWidth={2}
                      />
                    </g>
                  );
                })()}
              {intersectMode && hoverIntersect && (
                <g pointerEvents="none">
                  <circle
                    cx={hoverIntersect.screen[0]}
                    cy={hoverIntersect.screen[1]}
                    r={11}
                    fill="rgba(40, 96, 206, 0.18)"
                    stroke="#2860ce"
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={hoverIntersect.screen[0]}
                    cy={hoverIntersect.screen[1]}
                    r={5}
                    fill="#2860ce"
                    stroke="#ffffff"
                    strokeWidth={2}
                  />
                </g>
              )}
            </svg>
            </div>
            {!dynamicsOpen && (
              <div className="graph-zoom-float" role="group" aria-label="Zoom controls">
              <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => zoom(0.8)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Reset view"
                title="Reset view"
                onClick={() =>
                  camera({ x: 0, y: 0, span: view.span, heightSpan: 0, yaw: view.yaw, pitch: view.pitch })
                }
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="4" y="4" width="16" height="16" rx="3" />
                  <circle cx="12" cy="12" r="2" fill="currentColor" />
                </svg>
              </button>
              <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => zoom(1.25)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
              </button>
            </div>
            )}
            <div
              className="graph-options worksheet-card"
              id="graph-options"
              role="region"
              aria-label="Graph settings"
              ref={settings}
              inert={!settingsOpen}
              tabIndex={-1}
            >
              <div className="worksheet-section-bar">
                <h2>Graph settings</h2>
                <button
                  aria-label="Close graph settings"
                  onClick={() => {
                    setSettingsOpen(false);
                    gear.current?.focus();
                  }}
                >
                  {' '}
                  &times;{' '}
                </button>
              </div>
              <div className="graph-row">
                {(['axes', 'grid'] as const).map((k) => (
                  <label key={k} className="worksheet-check">
                    <input type="checkbox" checked={v[k]} onChange={() => camera({ [k]: !v[k] })} />
                    {k === 'axes' ? 'Axes' : 'Grid'}
                  </label>
                ))}
                <small>
                  {mode === '2D'
                    ? 'Drag to pan or move a free point.'
                    : 'Drag to rotate. Shift + drag to pan.'}
                </small>
              </div>
              <AxisSettings v={v} camera={camera} frame={frame} axes={axes} mode={mode} />
              {(!axes || !v.heightSpan) && (
                <details className="graph-view-details">
                  <summary>
                    <Eye size={15} aria-hidden="true" />
                    <span>View settings</span>
                  </summary>
                  <div className="graph-style">
                    {(mode === '2D'
                      ? (['x', 'y', 'span'] as const)
                      : (['yaw', 'pitch', 'span'] as const)
                    ).map((k) => (
                      <label key={k}>
                        {
                          {
                            x: 'Center x',
                            y: 'Center y',
                            span: 'View width',
                            yaw: 'Yaw (rad)',
                            pitch: 'Pitch (rad)',
                          }[k]
                        }
                        <input
                          type="number"
                          step="any"
                          key={v[k]}
                          defaultValue={round(v[k])}
                          onBlur={(e) => {
                            const n = e.target.valueAsNumber;
                            if (Number.isFinite(n))
                              camera({ [k]: k === 'span' ? clamp(n, 0.1, 10000) : clamp(n, -1e6, 1e6) });
                            else e.target.value = String(v[k]);
                          }}
                        />
                      </label>
                    ))}
                  </div>
                </details>
              )}
              <GraphSettings v={v} mode={mode} camera={camera} tick={tick} />
              <div className="graph-row graph-export">
                <CustomSelect
                  ariaLabel="Image format"
                  value={format}
                  options={[
                    { value: 'PNG', label: 'PNG' },
                    { value: 'SVG', label: 'SVG' },
                  ]}
                  onChange={(val) => setFormat(val)}
                />
                <CustomSelect
                  ariaLabel="Image size"
                  value={String(width)}
                  options={[800, 1600, 3200].map((w) => {
                    const pixels = exportWidth(w);
                    return {
                      value: String(w),
                      label: `${pixels} \u00D7 ${Math.round((pixels * frame.H) / frame.W)}`,
                    };
                  })}
                  onChange={(val) => setWidth(+val)}
                />
                <label className="worksheet-check">
                  <input type="checkbox" checked={!white} onChange={() => setWhite(!white)} />
                  Transparent
                </label>
                <button
                  className="worksheet-primary graph-export-btn"
                  disabled={
                    !dynamicsOpen &&
                    ((!v.axes && !v.grid && !objects.some((o) => o.visible)) ||
                      objects.some((o) => o.visible && errors.has(o.id)))
                  }
                  onClick={() => {
                    if (dynamicsOpen) {
                      const c = document.querySelector<HTMLCanvasElement>('.dyn-canvas');
                      if (!c) return;
                      const a = document.createElement('a');
                      a.href = c.toDataURL('image/png');
                      a.download = `dynamical-${dyn.subView}.png`;
                      a.click();
                      if (shouldTriggerFeedback('graph_studio', 1, true)) setFbOpen(true);
                      return;
                    }
                    if (mode === '3D' && webglReady) {
                      flushSync(() => setExporting(true));
                    }
                    exportGraph(svg.current!, format, exportWidth(width), white)
                      .then(() => {
                        if (shouldTriggerFeedback('graph_studio', 1, true)) setFbOpen(true);
                      })
                      .catch(() =>
                        setMessage('Export failed. Try a smaller image.'),
                      )
                      .finally(() => setExporting(false));
                  }}
                >
                  <Download size={15} aria-hidden="true" />
                  <span>Export {format}</span>
                </button>
              </div>
              <p className="worksheet-help">
                {objects.some((o) => o.visible && errors.has(o.id))
                  ? 'Correct or hide the flagged objects before exporting.'
                  : 'Both views autosave in this browser. Save a project to edit it on another device.'}
              </p>
            </div>
          </section>
        </div>
      </div>
      <AiAuthModal open={authOpen} onClose={() => setAuthOpen(false)} onSuccess={() => setAiOpen(true)} />
      <AiPricingModal open={pricingOpen} onClose={() => setPricingOpen(false)} dailyUsed={dailyUsed} />
      <FeedbackModal open={fbOpen} onClose={() => setFbOpen(false)} tool="graph-studio" />
      {keyboardTarget && (
        <MathKeyboard
          key={keyboardTarget.input.id}
          mode={mode}
          targetLabel={keyboardTarget.label}
          initialValue={keyboardTarget.initialValue}
          selection={keyboardTarget.selection}
          maxLength={keyboardTarget.input.maxLength}
          onConfirm={applyMathDraft}
          onClose={closeMathKeyboard}
          onLoadPreset={(preset) => { setKeyboardTarget(null); handleLoadPreset(preset); }}
        />
      )}
    </main>
  );
}
