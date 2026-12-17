export function numberStepper(parent, label, value, callback, opts = {}) {

    const min  = opts.min  ?? -Infinity;
    const max  = opts.max  ??  Infinity;
    const step = opts.step ?? 1;
    const inline = opts.inline ?? false;
    const width = opts.width;

    const wrapper = document.createElement("div");
    wrapper.className = "component-field number-stepper";

    if (inline) {
        wrapper.style.display = "flex";
        wrapper.style.alignItems = "center";
        wrapper.style.gap = "8px";
        wrapper.style.margin = "6px 0";
        wrapper.style.width = width || "auto";
        wrapper.style.flex = width ? "0 0 auto" : "0 1 auto";
    } else if (width) {
        wrapper.style.width = width;
    }

    if (label) {
        const lbl = document.createElement("label");
        lbl.className = "component-label";
        lbl.textContent = label;
        if (inline) {
            lbl.style.margin = "0";
            lbl.style.whiteSpace = "nowrap";
        }
        wrapper.appendChild(lbl);
    }

    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.alignItems = "stretch";
    row.style.gap = "0";
    if (inline) {
        row.style.flex = "1 1 auto";
        row.style.minWidth = "0";
    }

    const input = document.createElement("input");
    input.className = "inp";
    input.type = "number";
    input.step = String(step);
    if (min !== -Infinity) input.min = String(min);
    if (max !== Infinity) input.max = String(max);
    input.value = value ?? "";
    input.style.flex = "1 1 0";
    input.style.minWidth = "0";
    input.style.width = "4em";
    input.style.boxSizing = "border-box";
    input.style.textAlign = "center";
    input.style.borderTopRightRadius = "0";
    input.style.borderBottomRightRadius = "0";

    const minus = document.createElement("button");
    minus.type = "button";
    minus.className = "btn";
    minus.textContent = "\u2212";
    minus.style.width = "1.8em";
    minus.style.flex = "0 0 auto";
    minus.style.padding = "0";
    minus.style.borderRadius = "0";
    minus.setAttribute("aria-label", "Decrease");

    const plus = document.createElement("button");
    plus.type = "button";
    plus.className = "btn";
    plus.textContent = "+";
    plus.style.width = "1.8em";
    plus.style.flex = "0 0 auto";
    plus.style.padding = "0";
    plus.style.borderTopLeftRadius = "0";
    plus.style.borderBottomLeftRadius = "0";
    plus.setAttribute("aria-label", "Increase");

    function clamp(n) {
        if (min !== -Infinity && n < min) n = min;
        if (max !== Infinity  && n > max) n = max;
        return n;
    }

    function emit(n) {
        input.value = String(n);
        callback?.(n);
    }

    function stepBy(dir) {
        const cur = Number(input.value);
        const base = Number.isFinite(cur)
            ? cur
            : (Number.isFinite(min) ? min : 0);
        emit(clamp(base + dir * step));
    }

    minus.onclick = () => stepBy(-1);
    plus.onclick  = () => stepBy(+1);
    input.oninput = () => {
        const n = Number(input.value);
        if (Number.isFinite(n)) callback?.(n);
    };
    input.onchange = () => {
        const n = Number(input.value);
        if (!Number.isFinite(n)) {
            emit(clamp(Number.isFinite(min) ? min : 0));
            return;
        }
        emit(clamp(n));
    };

    row.appendChild(input);
    row.appendChild(minus);
    row.appendChild(plus);
    wrapper.appendChild(row);

    if (parent) parent.appendChild(wrapper);

    input.wrapper = wrapper;
    return input;
}