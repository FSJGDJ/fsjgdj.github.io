interface Entry {
  url: string;
  title: string;
  date: string;
  week?: number;
  description: string;
  tags: string[];
  text: string;
}

let index: Entry[] | undefined;
let controller: AbortController | undefined;
const historyKey = "blog:recent-searches";

function readHistory(): string[] {
  try {
    const values = JSON.parse(localStorage.getItem(historyKey) ?? "[]");
    return Array.isArray(values) ? values.filter(v => typeof v === "string").slice(0, 5) : [];
  } catch { return []; }
}

function findPosts(entries: Entry[], terms: string[]) {
  return entries.flatMap(post => {
    const tags = post.tags.join(" · ") + (post.week ? " · WEEK " + post.week : "");
    const fields = [post.title, tags, post.description, post.text].map(s => s.toLowerCase());
    let score = 0;
    let snippet = post.description;
    for (const term of terms) {
      const field = fields.findIndex(s => s.includes(term));
      if (field === -1) return [];
      score += [10, 6, 3, 1][field];
      if (field === 1) snippet = tags;
      if (field === 3) {
        const start = Math.max(0, fields[3].indexOf(term) - 25);
        snippet = (start ? "…" : "") + post.text.slice(start);
      }
    }
    if (snippet.length > 86) snippet = snippet.slice(0, 86) + "…";
    return [{ post, score, snippet }];
  }).sort((a, b) => b.score - a.score);
}

function highlight(target: HTMLElement, text: string, pattern: RegExp | null) {
  if (!pattern) { target.textContent = text; return; }
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const mark = document.createElement("mark");
    mark.textContent = match[0];
    target.append(text.slice(last, match.index), mark);
    last = match.index! + match[0].length;
  }
  target.append(text.slice(last));
}

export function initSearch() {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  const dialog = document.querySelector<HTMLDialogElement>("#site-search")!;
  const input = dialog.querySelector("input")!;
  const status = dialog.querySelector<HTMLElement>('[role="status"]')!;
  const results = dialog.querySelector<HTMLElement>('[role="listbox"]')!;
  const recent = dialog.querySelector("section")!;
  const history = dialog.querySelector<HTMLElement>(".history")!;
  let selected = -1;

  function select(next: number, scroll = true) {
    if (!results.children.length) return;
    results.children[selected]?.setAttribute("aria-selected", "false");
    selected = (next + results.children.length) % results.children.length;
    const row = results.children[selected];
    row.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", row.id);
    if (scroll) row.scrollIntoView({ block: "nearest", behavior: "instant" });
  }

  function render() {
    const query = input.value.trim();
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const saved = readHistory();
    recent.hidden = !!query || !saved.length;
    history.replaceChildren();
    if (!recent.hidden) {
      for (const word of saved) {
        const button = document.createElement("button");
        button.textContent = word;
        button.onclick = () => { input.value = word; input.focus(); render(); };
        history.append(button);
      }
    }
    results.replaceChildren();
    input.removeAttribute("aria-activedescendant");
    selected = -1;
    if (!index) { status.textContent = "正在加载文章…"; return; }
    const matches = findPosts(index, terms);
    status.textContent = query
      ? matches.length ? "找到 " + matches.length + " 篇文章" : "没有找到相关文章，试试更短的关键词。"
      : "最近更新";
    const pattern = terms.length
      ? new RegExp(terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "gi")
      : null;
    for (const { post, snippet } of query ? matches : matches.slice(0, 5)) {
      const i = results.children.length;
      const row = document.createElement("a");
      row.href = post.url;
      row.id = "result-" + i;
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", "false");
      row.tabIndex = -1;
      const title = document.createElement("strong");
      const date = document.createElement("time");
      const detail = document.createElement("small");
      highlight(title, post.title, pattern);
      date.dateTime = date.textContent = post.date;
      row.append(title, date);
      if (query) { highlight(detail, snippet, pattern); row.append(detail); }
      row.onpointermove = () => { if (selected !== i) select(i, false); };
      row.onclick = () => {
        if (query) {
          const words = [query, ...saved.filter(w => w !== query)].slice(0, 5);
          try { localStorage.setItem(historyKey, JSON.stringify(words)); } catch {}
        }
        dialog.close();
      };
      results.append(row);
    }
    results.scrollTop = 0;
    select(0, false);
  }

  async function open() {
    if (dialog.open || document.querySelector("dialog[open]")) return;
    input.value = "";
    dialog.showModal();
    input.focus();
    render();
    if (index) return;
    try {
      const response = await fetch("/search.json", { signal });
      if (!response.ok) throw new Error();
      index = await response.json();
      render();
    } catch {
      if (!signal.aborted) status.textContent = "文章加载失败，请关闭后重试。";
    }
  }

  document.querySelectorAll(".search-trigger").forEach(button => {
    const shortcut = button.querySelector("kbd");
    if (shortcut && /Mac|iPhone|iPad/.test(navigator.platform)) shortcut.textContent = "⌘ K";
    button.addEventListener("click", open, { signal });
  });
  document.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (dialog.open) input.focus();
      else void open();
    }
  }, { signal });
  input.oninput = render;
  input.onkeydown = event => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      select(selected + (event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "Enter" && selected !== -1) {
      event.preventDefault();
      (results.children[selected] as HTMLAnchorElement).click();
    } else if (event.key === "Escape") {
      event.preventDefault();
      dialog.close();
    }
  };
  dialog.querySelector<HTMLButtonElement>(".clear")!.onclick = () => {
    try { localStorage.removeItem(historyKey); } catch {}
    input.focus();
    render();
  };
  dialog.querySelector<HTMLButtonElement>(".close")!.onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  };
}
