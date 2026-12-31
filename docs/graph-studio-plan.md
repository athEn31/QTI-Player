# 2D & 3D Graph Studio: research and implementation plan

Research date: 30 December 2026. Status: proposed scope; implementation has not started.

## Placement in QTI Elite

Create a standalone **2D & 3D Graph Studio**, under **Authoring**, at `/tools/graph-studio`.

Graph creation needs its own workspace. Connect its exports to QTI Builder, QTI Renderer, and Print & PDF Worksheet Export. MathML & LaTeX Converter remains responsible for formula conversion; SVG Graphic Sanitizer remains responsible for sanitizing vector assets.

Use the existing compact home-icon header, navy palette, pill buttons, 24px cards, and established focus styles. Keep the graph canvas prominent. Do not add a marketing introduction above the editor.

## What GeoGebra offers

GeoGebra is a family of applications. Its standalone Graphing Calculator does not have the same capabilities as Calculator Suite or Classic. Calculator Suite combines graphing, geometry, CAS, 3D, and probability functionality; Classic is also used for authoring constructions. See the [official application comparison](https://help.geogebra.org/hc/en-us/articles/10448452419613-Comparison-of-GeoGebra-Math-Apps) and [feature overview](https://help.geogebra.org/hc/en-us/articles/10445800380957-GeoGebra-Tools-and-Features-An-Overview).

| Area | GeoGebra capabilities relevant to this project |
| --- | --- |
| 2D plotting | Functions, parametric and polar curves, polynomial implicit curves, inequalities, and multiple expressions in a view. |
| Geometry | Points, lines, segments, rays, vectors, circles, conics, polygons, constructions, and measurements. |
| 3D | Points, vectors, lines, planes, surfaces, and solids such as spheres, cylinders, cones, prisms, and pyramids. |
| Dynamic behavior | Sliders, movable points, linked objects, animation, traces, and construction steps. |
| Analysis | Function special points, derivatives, integrals, equation solving, value tables, and regression, depending on the selected app. |
| Statistics | Probability tools, statistical tests, and spreadsheet/data features in applicable apps. |
| Authoring | Object properties, labels, text/formulas, layers, conditional visibility, and scripting. |
| Persistence/export | Editable constructions, sharing/embedding, and image exports; capabilities differ by view and application. |

References: [curve types](https://geogebra.github.io/docs/manual/en/Curves/), [3D objects and view controls](https://geogebra.github.io/docs/manual/en/3D_Graphics_View/), [advanced properties](https://geogebra.github.io/docs/manual/en/Advanced_Features/), and [current image-export command](https://geogebra.github.io/docs/manual/en/commands/ExportImage/).

## Editing model

Separate mathematical edits from visual edits and camera/view edits.

| Editing category | Planned controls |
| --- | --- |
| Definitions | Change formulas, coefficients, coordinates, domains, parameter ranges, endpoints, and slider values. |
| Construction | Add/redefine objects; drag free points; constrain points to paths; translate, rotate, reflect, and scale supported objects. |
| Dependencies | Recalculate descendants when parents change; identify parent objects; explain why a dependent object cannot move independently. |
| Organization | Rename, duplicate, delete, select multiple objects, hide/show, lock/unlock, and undo/redo. Confirm deletion when dependent objects would be removed. |
| Appearance | Color, stroke thickness/dashes, point markers, labels/captions, font size, fill, opacity, and selected-object properties. |
| 2D view | Pan/zoom, fit/reset, bounds, axis labels, units, tick spacing, grid visibility/spacing, and equal-axis scaling. |
| 3D view | Orbit, pan, zoom, reset, standard views, projection, axis/plane visibility, and object transparency. |
| Dynamic settings | Slider minimum/maximum/step; play/pause; later conditional visibility, traces, and layers. |

GeoGebra distinguishes free, dependent, and fixed objects. Our controls must respect those distinctions. See [object dependencies](https://geogebra.github.io/docs/manual/en/Free_Dependent_and_Auxiliary_Objects/), [properties dialog](https://geogebra.github.io/docs/manual/en/Properties_Dialog/), [object properties](https://geogebra.github.io/docs/manual/en/Object_Properties/), and [axes/grid customization](https://geogebra.github.io/docs/manual/en/Customizing_the_Graphics_View/).

Mathematical editing requires equations, construction definitions, or a supported editable project. An imported PNG or arbitrary SVG can be a backdrop; recovering its original mathematical construction is outside the initial scope.

## Engine decision

Recommended direction: a QTI Elite editor with a replaceable rendering adapter and a versioned project model. Evaluate **JSXGraph first** for 2D geometry/plotting and its available 3D objects. Its official site documents 2D/3D support, curve/surface plotting, and MIT/LGPL licensing. It is a library, so we still need to build the editor, properties panels, persistence, history, and QTI integrations. See [JSXGraph](https://jsxgraph.org/).

Before committing, build a small capability prototype covering discontinuous functions, implicit curves, draggable dependent constructions, parameterized 3D surfaces, camera controls, SVG export, and project reload. Measure correctness, responsiveness, and export fidelity. If its 3D capabilities do not meet the agreed requirements, evaluate a separate WebGL renderer rather than promising unsupported surface types.

Use a restricted mathematical expression parser and bounded evaluation. Do not execute user expressions as unrestricted JavaScript. Keep large computations cancellable. A candidate is [math.js expression parsing](https://mathjs.org/docs/expressions/), subject to its [security guidance](https://mathjs.org/docs/expressions/security.html) and dependency review.

Alternative: GeoGebra embedding offers existing application functionality and APIs for object changes, events, saved state, and exports. Its [embedding documentation](https://geogebra.github.io/docs/reference/en/GeoGebra_Apps_Embedding/) and [API](https://geogebra.github.io/docs/reference/en/GeoGebra_Apps_API/) support that route. However, the project's `index.html` includes AdSense code. GeoGebra's [published license](https://www.geogebra.org/license) explicitly includes advertising/sponsorship-related uses in its commercial examples. Resolve the applicable license before choosing embedding. Do not assume a free-to-access site qualifies as non-commercial.

## Delivery sequence

### Milestone 0: prove the engine and project model

- Confirm the supported object/input matrix and licensing choice.
- Prototype representative 2D and 3D scenes, dependency updates, export, and reload.
- Store object IDs, definitions, dependencies, styles, slider settings, and view/camera state in a versioned project format.
- Keep rendering-library instances outside saved data.

### Milestone 1: complete core 2D and 3D editor

Both dimensions belong in the first public release.

- 2D: explicit functions, restricted/piecewise functions, points, lines, segments, vectors, circles, and basic polygons.
- 3D: points, lines/vectors, planes, spheres, and explicit surfaces of the form `z = f(x, y)`.
- Multiple objects, linked parameters, slider controls, basic animation, editable definitions, and coordinate inputs.
- Object styling, visibility, labels, locking, and undo/redo.
- 2D bounds/axes/grid controls and 3D camera navigation/reset.
- Local autosave and editable project JSON import/export, with validation and clear errors.
- 2D SVG/PNG export, 3D PNG snapshots, transparent/white backgrounds, and export dimensions.
- Preserve editable source alongside snapshots. Image export alone is not editable project persistence.

### Milestone 2: broader mathematics and construction tools

- Polar and parametric curves, polynomial implicit curves, and supported inequality shading.
- Parametric 3D curves/surfaces, cylinders/cones/prisms/pyramids, and supported quadric surfaces.
- Intersections, roots/extrema, tangents, measurements, and geometric transformations.
- Standard 3D camera views, projection controls, cross-sections where supported, and resolution controls.
- CSV point import, value tables, basic fitting/regression, layers, and conditional visibility.

Numerical analysis and exact symbolic CAS are separate capabilities. Full symbolic algebra, general equation solving, probability/spreadsheet parity, arbitrary scripting, CAD/mesh editing, collaboration, and `.ggb` import are separate future projects, not implied first-release features.

### Milestone 3: assessment and worksheet integration

- **QTI Builder:** insert a graph snapshot, alt text, and a relative asset reference into a question; retain the author's editable project separately.
- **Worksheet Export:** insert the graph snapshot with stable sizing; allow separate student and teacher versions.
- **QTI Renderer:** display exported graph assets consistently.
- **Interactive responses:** add defined learner actions such as moving a point or changing a slider, then map their state to supported QTI responses. Treat custom/PCI delivery as a separate interoperability feature, tested against the renderer and target LMS.
- Exclude teacher solutions from student exports. Disabling a control is not a substitute for separating answer data.

A generic embedded graph is not automatically a scored QTI interaction.

## Workspace layout

- Top: home icon, compact title, 2D/3D switch, undo/redo, open/save, export.
- Left: expression input and object list with visibility toggles and errors.
- Center: graph canvas and navigation tools.
- Right: properties of the current selection, with a view-settings panel when nothing is selected.
- Sliders: compact controls beneath the object list or canvas.
- Mobile: switchable panels so the canvas retains usable space.

## Completion checks

- Editing a parameter updates every dependent object; undo/redo restores definitions and appearance.
- Discontinuities do not produce false connecting lines; invalid domains remain unplotted.
- Undefined variables and cyclic dependencies produce actionable errors.
- Save/open preserves definitions, styles, dependencies, sliders, and camera/view settings.
- 2D and 3D state survives switching views.
- Keyboard selection and numeric coordinate editing provide alternatives to dragging.
- SVG/PNG output matches the selected view and requested dimensions.
- Worksheet/PDF output includes readable graph labels and the intended crop.
- Exported student content excludes teacher-only answers and constructions.
- Required cases run on desktop and touch layouts without freezing the interface.
