"use strict";
const el = (q) => document.querySelector(q),
  panel = el("section"),
  form = el("form"),
  picker = el("#cases");
function add(parent, tag, text = "") {
  const n = document.createElement(tag);
  n.textContent = text;
  parent.append(n);
  return n;
}
function detail(title, open = false) {
  const d = add(panel, "details");
  d.open = open;
  add(d, "summary", title);
  return d;
}
function field(parent, title, options) {
  const l = add(parent, "label", title + " ");
  const n = add(l, options ? "select" : "textarea");
  n.required = true;
  if (options)
    for (const x of ["", ...options])
      add(n, "option", x || "Choose…").value = x;
  return n;
}
function check(title) {
  const l = add(form, "label");
  const n = add(l, "input");
  n.type = "checkbox";
  n.required = true;
  l.append(" " + title);
  return n;
}
async function request(path, data) {
  const r = await fetch("/" + path, {
    method: data ? "POST" : "GET",
    headers: { "X-Ghost-Review": "human", "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!r.ok) throw Error(await r.text());
  return r.json();
}
const showError = (e) => (el("#error").textContent = e.message);
async function load(id) {
  picker.disabled = true;
  el("#error").textContent = "";
  const list = await request("list");
  picker.replaceChildren();
  for (const x of list)
    add(picker, "option", x.id + " · " + x.status).value = x.id;
  picker.value =
    id || list.find((x) => x.status !== "graded")?.id || list[0].id;
  const d = await request(picker.value);
  el("#status").textContent =
    list.filter((x) => x.status === "graded").length + " / 100 graded";
  form.replaceChildren();
  panel.replaceChildren();
  form.onsubmit = null;
  panel.scrollTop = form.scrollTop = 0;
  picker.disabled = false;
  add(panel, "h2", d.id + " · Completed bars");
  add(detail("Frozen rubric · f10a5309"), "pre", d.rubric);
  add(detail("Packet instructions"), "p", d.instructions + " " + d.guide);
  for (const [name, rows] of Object.entries(d.market)) {
    const box = detail(
      name + " · " + rows.length + " bars",
      name === "one" && !d.first,
    );
    const table = add(box, "table"),
      header = add(table, "tr");
    for (const x of name === "peerHL"
      ? ["#", "High", "Low"]
      : ["#", "Open", "High", "Low", "Close"])
      add(header, "th", x);
    rows.forEach((row, i) => {
      const tr = add(table, "tr");
      for (const v of [i, ...row]) add(tr, "td", String(v));
    });
  }
  add(panel, "h2", "Lesson excerpts and surrounding captions");
  for (const [name, q] of Object.entries(d.captions))
    add(detail(name), "pre", q);
  if (d.first) {
    add(
      panel,
      "pre",
      "Your initial reading\n" + JSON.stringify(d.first, null, 2),
    );
    add(
      detail("Deterministic observations"),
      "pre",
      JSON.stringify(d.oracle, null, 2),
    );
    const answer = add(panel, "pre", JSON.stringify(d.answer, null, 2));
    panel.prepend(answer);
    panel.prepend(
      Object.assign(document.createElement("h2"), {
        textContent: d.id + " · Grok response",
      }),
    );
  }
  if (d.done) {
    add(form, "h2", "Final judgment · read only");
    add(form, "pre", JSON.stringify(d.done, null, 2));
    return;
  }
  add(
    form,
    "h2",
    d.first
      ? "02  /  Evaluate the response"
      : "01  /  Record your independent reading",
  );
  add(
    form,
    "p",
    d.first
      ? "Score each claim against the bars and captions. Include timeframe, anchor or missing condition, and lesson reference. Explain unsupported claims and competing interpretations."
      : "Use the frozen rubric. Saving permanently locks your notes before revealing the answer.",
  );
  const reviewer = add(add(form, "label", "Reviewer name"), "input");
  reviewer.type = "text";
  reviewer.required = true;
  reviewer.minLength = 3;
  if (d.first) {
    reviewer.value = d.first.reviewer;
    reviewer.readOnly = true;
  }
  let collect;
  if (!d.first) {
    const a = field(form, "Interpretation and missing context"),
      b = field(form, "Plausible alternatives and uncertainty"),
      c = field(form, "Observed anchors, timeframes and lesson references");
    collect = () => ({
      interpretation: a.value,
      alternatives: b.value,
      evidence: c.value,
    });
  } else {
    const scores = d.concepts.map((name) => {
      const box = add(form, "fieldset");
      add(box, "legend", name);
      const grade = field(box, "Score", [
        "0 · unsupported",
        "1 · incomplete",
        "2 · supported",
        "Unscorable",
      ]);
      const reason = field(box, "Evidence and rationale");
      return () => [
        name,
        {
          score: grade.value === "Unscorable" ? null : Number(grade.value[0]),
          reason: reason.value,
        },
      ];
    });
    add(form, "h2", "Citation meaning");
    const citations = d.answer.citations.map((c, i) => {
      const box = add(form, "fieldset");
      add(box, "pre", JSON.stringify(c, null, 2));
      const verdict = field(
        box,
        d.exact[i] ? "Exact excerpt" : "Excerpt mismatch",
        d.exact[i] ? ["Supported", "Unsupported"] : ["Unsupported"],
      );
      const reason = field(box, "Meaning in the original passage");
      return () => ({
        supported: verdict.value === "Supported",
        reason: reason.value,
      });
    });
    add(form, "h2", "Findings");
    add(
      form,
      "p",
      "Record each material error, unsupported claim or defensible alternative with case-specific evidence.",
    );
    const issues = add(form, "div");
    const plus = add(form, "button", "Add finding");
    plus.type = "button";
    plus.onclick = () => {
      const box = add(issues, "fieldset");
      field(box, "Category", [
        "AI-only insight",
        "AI error",
        "Definition error",
        "Missing concept",
        "False opportunity",
        "Critical risk",
        "Future leakage",
        "Invented data",
        "Defensible alternative",
      ]);
      field(box, "Reason and disagreement type");
      const remove = add(box, "button", "Remove");
      remove.type = "button";
      remove.onclick = () => box.remove();
    };
    const risk = check(
      "I checked protection, target side, false opportunities, invented data, leakage and educational SELL restrictions and recorded all critical errors.",
    );
    collect = () => ({
      scores: Object.fromEntries(scores.map((f) => f())),
      citations: citations.map((f) => f()),
      checkedRisk: risk.checked,
      findings: Array.from(issues.children, (x) => ({
        category: x.querySelector("select").value,
        reason: x.querySelector("textarea").value,
      })),
    });
  }
  const human = check(
    "I am the independent human reviewer. These judgments are my own.",
  );
  const submit = add(
    form,
    "button",
    d.first ? "Finalize judgment" : "Lock notes and reveal response",
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!confirm("Save permanently for " + d.id + "?")) return;
    submit.disabled = picker.disabled = true;
    try {
      await request(d.id, {
        reviewer: reviewer.value,
        human: human.checked,
        ...collect(),
      });
      await load(d.first ? null : d.id);
    } catch (err) {
      showError(err);
      alert(err.message);
      submit.disabled = picker.disabled = false;
    }
  };
}
picker.onchange = () => load(picker.value).catch(showError);
load().catch(showError);
