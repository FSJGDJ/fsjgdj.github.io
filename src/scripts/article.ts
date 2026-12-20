async function copy(text: string, button: HTMLButtonElement, label: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.style.cssText = "position:fixed;top:-100vh";
    document.body.append(field);
    field.select();
    try {
      if (!document.execCommand("copy")) throw new Error();
    } catch {
      button.textContent = "复制失败";
      window.setTimeout(() => { button.textContent = label; }, 1800);
      return;
    } finally {
      field.remove();
      button.focus({ preventScroll: true });
    }
  }
  button.textContent = "✓ 已复制";
  button.classList.add("copied");
  window.setTimeout(() => {
    button.textContent = label;
    button.classList.remove("copied");
  }, 1800);
}

function control(label: string, title: string) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.title = title;
  button.setAttribute("aria-label", title);
  return button;
}

function enhanceCode(pre: HTMLPreElement, index: number) {
  const lines = Array.from(pre.querySelectorAll<HTMLElement>(".line"));
  const wrap = document.createElement("div");
  wrap.className = "code-block";
  const bar = document.createElement("div");
  bar.className = "code-bar";
  const language = document.createElement("span");
  language.textContent = pre.dataset.language || "text";
  const numbers = control("#", "显示行号");
  const duplicate = control("复制", "复制代码");
  duplicate.setAttribute("aria-live", "polite");
  bar.append(language, numbers, duplicate);
  pre.replaceWith(wrap);
  wrap.append(bar, pre);
  pre.id ||= "snippet-" + index;

  function setNumbers(on: boolean) {
    wrap.classList.toggle("numbered", on);
    numbers.setAttribute("aria-pressed", String(on));
  }
  numbers.hidden = lines.length < 2;
  setNumbers(lines.length > 1 && !matchMedia("(max-width: 640px)").matches);
  numbers.onclick = () => setNumbers(!wrap.classList.contains("numbered"));
  duplicate.onclick = () => {
    const text = lines.length ? lines.map(line => line.textContent).join("\n") : pre.textContent;
    if (text) void copy(text, duplicate, "复制");
  };

  // 通过 CSS 生成行号，复制时只取 Shiki 渲染的正文。
  lines.forEach((line, i) => {
    line.dataset.line = String(i + 1);
    line.title = "单击标记或取消标记此行";
  });
  pre.addEventListener("click", event => {
    if (!(event.target instanceof Element) || window.getSelection()?.toString()) return;
    event.target.closest(".line")?.classList.toggle("marked");
  });
  if (lines.length > 20 && !pre.closest("details")) {
    const fold = control("", "展开代码");
    fold.className = "code-fold";
    fold.setAttribute("aria-controls", pre.id);
    function expand(open: boolean) {
      wrap.classList.toggle("collapsed", !open);
      fold.setAttribute("aria-expanded", String(open));
      fold.title = open ? "收起代码" : "展开代码";
      fold.setAttribute("aria-label", fold.title);
      fold.textContent = open ? "收起代码  ↑" : `展开全部 ${lines.length} 行  ↓`;
    }
    fold.onclick = () => {
      const wasOpen = fold.getAttribute("aria-expanded") === "true";
      const above = wrap.getBoundingClientRect().top < 0;
      expand(!wasOpen);
      if (wasOpen && above) wrap.scrollIntoView({ block: "start", behavior: "instant" });
    };
    expand(false);
    wrap.append(fold);
  }
}

export function enhanceArticle(body: HTMLElement) {
  if (body.hasAttribute("data-enhanced")) return;
  body.setAttribute("data-enhanced", "");
  body.querySelectorAll<HTMLPreElement>("pre.astro-code").forEach(enhanceCode);
  body.querySelectorAll<HTMLElement>("h2[id], h3[id]").forEach(heading => {
    const link = control("#", "复制章节链接");
    link.className = "section-link";
    link.setAttribute("aria-live", "polite");
    link.onclick = () => {
      const url = new URL(location.href);
      url.hash = heading.id;
      void copy(url.href, link, "#");
    };
    heading.append(link);
  });
}
