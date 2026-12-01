/* MATRIXLAB V3.0 — semua operasi sampai 100 × 100 */

const MAX_DIM = 100;      // batas ukuran semua operasi (100 × 100)
const MAX_SOLVE = 100;    // batas operasi eliminasi (RREF, invers, det, LU)
const PREVIEW = 10;       // jumlah baris/kolom yang ditampilkan di tabel
const STEP_CELLS = 64;    // langkah hanya dicatat untuk matriks kecil
const STEP_LIMIT = 150;
const EPS = 1e-10;
const LARGE = new Set(["add", "sub", "mul", "mulBA", "trA", "trB"]);

const $ = id => document.getElementById(id);
const zeros = (r, c) => Array.from({ length: r }, () => new Float64Array(c));
const clone = M => M.map(r => Float64Array.from(r));

const store = { A: zeros(2, 2), B: zeros(2, 2) };
let steps = [], skipped = 0;

/* ---------- Format ---------- */
function fmt(x) {
    if (Math.abs(x) < EPS) return "0";
    return String(parseFloat(x.toFixed(4)));
}
function scalar(x) {
    if (Math.abs(x) < EPS) return "0";
    return (Math.abs(x) >= 1e9 || Math.abs(x) < 1e-4) ? x.toExponential(6) : fmt(x);
}
function table(M, lim = PREVIEW) {
    const r = M.length, c = M[0].length;
    const pr = Math.min(r, lim), pc = Math.min(c, lim);
    let h = '<div class="tscroll"><table class="mt">';
    for (let i = 0; i < pr; i++) {
        h += "<tr>";
        for (let j = 0; j < pc; j++) h += `<td>${fmt(M[i][j])}</td>`;
        if (pc < c) h += "<td>…</td>";
        h += "</tr>";
    }
    if (pr < r) h += `<tr><td colspan="${pc + (pc < c ? 1 : 0)}">⋮ ukuran penuh ${r} × ${c}</td></tr>`;
    return h + "</table></div>";
}

/* Tabel hasil: pratinjau + tombol untuk menampilkan seluruh isi matriks */
const fullResults = [];
function resultTable(M) {
    const k = fullResults.push(M) - 1;
    const cut = M.length > PREVIEW || M[0].length > PREVIEW;
    return `<div class="tblock" data-k="${k}">${table(M)}` +
        (cut ? `<button type="button" class="show-all">Tampilkan semua (${M.length} × ${M[0].length})</button>` : "") + "</div>";
}
function toggleFull(btn) {
    const blk = btn.closest(".tblock"), M = fullResults[+blk.dataset.k];
    const open = btn.dataset.open === "1";
    blk.querySelector(".tscroll").outerHTML = table(M, open ? PREVIEW : Infinity);
    btn.dataset.open = open ? "0" : "1";
    btn.textContent = open ? `Tampilkan semua (${M.length} × ${M[0].length})` : "Ringkas";
}

/* ---------- Input matriks ---------- */
function clampDim(el) {
    let v = Math.round(+el.value) || 1;
    v = Math.min(MAX_DIM, Math.max(1, v));
    el.value = v;
    return v;
}

function render(n) {
    const M = store[n], r = M.length, c = M[0].length, box = $("grid" + n);
    $("dim" + n).textContent = r + " × " + c;
    box.className = "mgrid";
    box.style.gridTemplateColumns = `repeat(${c}, 58px)`;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < r; i++) {
        for (let j = 0; j < c; j++) {
            const inp = document.createElement("input");
            inp.value = String(M[i][j]);
            inp.inputMode = "decimal";
            inp.dataset.i = i;
            inp.dataset.j = j;
            inp.setAttribute("aria-label", `${n}[${i + 1},${j + 1}]`);
            frag.appendChild(inp);
        }
    }
    box.replaceChildren(frag);
}

/* Tempel data dari Excel / Google Sheets / teks: dipisah Tab, spasi, atau titik koma */
function parseNum(s) {
    const v = parseFloat(s.replace(",", "."));
    return Number.isFinite(v) ? v : 0;
}
function pasteInto(n, e) {
    const t = e.target;
    if (t.dataset.i === undefined) return;
    const text = (e.clipboardData || window.clipboardData).getData("text").trim();
    if (!/[\t\n;\s]/.test(text)) return;                 // satu nilai saja: biarkan perilaku bawaan
    e.preventDefault();
    const rows = text.split(/\r?\n/).map(line => line.trim().split(/[\t;\s]+/)
        .flatMap(tok => tok.split(",").length > 2 ? tok.split(",") : [tok]).map(parseNum));
    const i0 = +t.dataset.i, j0 = +t.dataset.j;
    let M = store[n];
    const needR = Math.min(MAX_DIM, i0 + rows.length);
    const needC = Math.min(MAX_DIM, j0 + rows.reduce((m, x) => Math.max(m, x.length), 0));
    if (needR > M.length || needC > M[0].length) {            // perbesar matriks agar muat
        const R = zeros(Math.max(M.length, needR), Math.max(M[0].length, needC));
        for (let i = 0; i < M.length; i++) for (let j = 0; j < M[0].length; j++) R[i][j] = M[i][j];
        store[n] = M = R;
        $(n + "r").value = R.length;
        $(n + "c").value = R[0].length;
        render(n);
    }
    const box = $("grid" + n), cols = M[0].length;
    for (let k = 0; k < rows.length && i0 + k < M.length; k++)
        for (let l = 0; l < rows[k].length && j0 + l < cols; l++) {
            M[i0 + k][j0 + l] = rows[k][l];
            box.children[(i0 + k) * cols + (j0 + l)].value = String(rows[k][l]);
        }
}

function resize(n) {
    const r = clampDim($(n + "r")), c = clampDim($(n + "c"));
    const old = store[n], M = zeros(r, c);
    for (let i = 0; i < Math.min(r, old.length); i++)
        for (let j = 0; j < Math.min(c, old[0].length); j++) M[i][j] = old[i][j];
    store[n] = M;
    render(n);
}

function setMatrix(n, rows) {
    store[n] = rows.map(r => Float64Array.from(r));
    $(n + "r").value = rows.length;
    $(n + "c").value = rows[0].length;
    render(n);
}

function fill(n, kind) {
    const M = store[n];
    for (let i = 0; i < M.length; i++)
        for (let j = 0; j < M[0].length; j++)
            M[i][j] = kind === "rand" ? Math.floor(Math.random() * 19) - 9
                    : kind === "id" ? (i === j ? 1 : 0) : 0;
    render(n);
}

/* ---------- Operasi dasar ---------- */
function mul(X, Y) {
    const n = X.length, k = Y.length, m = Y[0].length, R = zeros(n, m);
    for (let i = 0; i < n; i++) {
        const Ri = R[i], Xi = X[i];
        for (let p = 0; p < k; p++) {
            const x = Xi[p];
            if (x === 0) continue;
            const Yp = Y[p];
            for (let j = 0; j < m; j++) Ri[j] += x * Yp[j];
        }
    }
    return R;
}

function addSub(X, Y, sign) {
    const R = zeros(X.length, X[0].length);
    for (let i = 0; i < X.length; i++)
        for (let j = 0; j < X[0].length; j++) R[i][j] = X[i][j] + sign * Y[i][j];
    return R;
}

function transpose(X) {
    const R = zeros(X[0].length, X.length);
    for (let i = 0; i < X.length; i++)
        for (let j = 0; j < X[0].length; j++) R[j][i] = X[i][j];
    return R;
}

/* ---------- Eliminasi Gauss-Jordan ---------- */
/* aug = jumlah kolom paling kanan yang hanya ikut dioperasikan (matriks augmented) */
function rref(M, log, aug = 0) {
    const R = clone(M), n = R.length, m = R[0].length, cols = m - aug;
    let r = 0, det = 1;
    const pivots = [];
    const note = t => {
        if (!log) return;
        if (steps.length >= STEP_LIMIT || n * m > STEP_CELLS) { skipped++; return; }
        steps.push([t, table(R)]);
    };
    note("Matriks awal");
    for (let c = 0; c < cols && r < n; c++) {
        let p = r;
        for (let i = r + 1; i < n; i++) if (Math.abs(R[i][c]) > Math.abs(R[p][c])) p = i;
        if (Math.abs(R[p][c]) < EPS) continue;
        if (p !== r) {
            [R[p], R[r]] = [R[r], R[p]];
            det = -det;
            note(`Tukar baris R${r + 1} ↔ R${p + 1}`);
        }
        const d = R[r][c];
        det *= d;
        if (Math.abs(d - 1) > EPS) {
            for (let j = 0; j < m; j++) R[r][j] /= d;
            note(`R${r + 1} ← R${r + 1} / ${fmt(d)}`);
        }
        for (let i = 0; i < n; i++) {
            if (i === r) continue;
            const f = R[i][c];
            if (Math.abs(f) < EPS) continue;
            for (let j = 0; j < m; j++) R[i][j] -= f * R[r][j];
            R[i][c] = 0;
            note(`R${i + 1} ← R${i + 1} − (${fmt(f)}) × R${r + 1}`);
        }
        pivots.push(c);
        r++;
    }
    return { R, rank: r, pivots, det: r === n && n === cols ? det : 0 };
}

/* ---------- Dekomposisi LU: PA = LU ---------- */
function luDecomp(A) {
    const n = A.length, U = clone(A), L = zeros(n, n), P = zeros(n, n);
    const perm = Array.from({ length: n }, (_, i) => i);
    for (let k = 0; k < n; k++) {
        let p = k;
        for (let i = k + 1; i < n; i++) if (Math.abs(U[i][k]) > Math.abs(U[p][k])) p = i;
        if (Math.abs(U[p][k]) < EPS) throw new Error("Matriks singular: dekomposisi LU tidak dapat dibentuk.");
        if (p !== k) {
            [U[p], U[k]] = [U[k], U[p]];
            [L[p], L[k]] = [L[k], L[p]];
            [perm[p], perm[k]] = [perm[k], perm[p]];
        }
        for (let i = k + 1; i < n; i++) {
            const f = U[i][k] / U[k][k];
            L[i][k] = f;
            for (let j = k; j < n; j++) U[i][j] -= f * U[k][j];
            U[i][k] = 0;
        }
    }
    for (let i = 0; i < n; i++) { L[i][i] = 1; P[i][perm[i]] = 1; }
    return { P, L, U };
}

/* ---------- Jalankan operasi ---------- */
function needSquare(M, nama) {
    if (M.length !== M[0].length) throw new Error(`Matriks ${nama} harus persegi (baris = kolom).`);
}

function compute(op) {
    const A = store.A, B = store.B;
    const dimA = `${A.length} × ${A[0].length}`, dimB = `${B.length} × ${B[0].length}`;
    steps = []; skipped = 0;

    if (!LARGE.has(op)) {
        const nm = op.endsWith("B") ? "B" : "A", m = store[nm];
        if (m.length > MAX_SOLVE || m[0].length > MAX_SOLVE)
            throw new Error(`Operasi ini dibatasi sampai ${MAX_SOLVE} × ${MAX_SOLVE}. Matriks ${nm} berukuran ${m.length} × ${m[0].length}.`);
    }

    switch (op) {
        case "add":
        case "sub":
            if (A.length !== B.length || A[0].length !== B[0].length)
                throw new Error(`Ukuran harus sama. A = ${dimA}, B = ${dimB}.`);
            return [{ t: op === "add" ? "A + B" : "A − B", M: addSub(A, B, op === "add" ? 1 : -1) }];
        case "mul":
            if (A[0].length !== B.length)
                throw new Error(`Kolom A harus sama dengan baris B. A = ${dimA}, B = ${dimB}.`);
            return [{ t: `A × B (${A.length} × ${B[0].length})`, M: mul(A, B) }];
        case "mulBA":
            if (B[0].length !== A.length)
                throw new Error(`Kolom B harus sama dengan baris A. B = ${dimB}, A = ${dimA}.`);
            return [{ t: `B × A (${B.length} × ${A[0].length})`, M: mul(B, A) }];
        case "trA": return [{ t: "Aᵀ", M: transpose(A) }];
        case "trB": return [{ t: "Bᵀ", M: transpose(B) }];
    }

    const nm = op.endsWith("B") ? "B" : "A", X = store[nm];

    if (op.startsWith("det")) {
        needSquare(X, nm);
        return [{ t: `det(${nm})`, v: scalar(rref(X, false).det) }];
    }
    if (op.startsWith("inv")) {
        needSquare(X, nm);
        const n = X.length, aug = zeros(n, 2 * n);
        for (let i = 0; i < n; i++) { aug[i].set(X[i]); aug[i][n + i] = 1; }
        const res = rref(aug, true, n);
        if (res.rank < n) throw new Error(`Matriks ${nm} singular (determinan = 0), sehingga tidak punya invers.`);
        const inv = zeros(n, n);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) inv[i][j] = res.R[i][n + j];
        return [{ t: `${nm}⁻¹`, M: inv }];
    }
    if (op.startsWith("rref") || op.startsWith("gj")) {
        const res = rref(X, op.startsWith("gj"));
        return [
            { t: `RREF(${nm})`, M: res.R },
            { t: "Rank", v: String(res.rank) },
            { t: "Kolom pivot", p: res.pivots.length ? res.pivots.map(c => c + 1).join(", ") : "tidak ada" }
        ];
    }
    if (op === "luA") {
        needSquare(A, "A");
        const { P, L, U } = luDecomp(A);
        return [{ t: "P (permutasi)", M: P }, { t: "L (segitiga bawah)", M: L }, { t: "U (segitiga atas)", M: U }];
    }
    throw new Error("Operasi tidak dikenal.");
}

function showResult(items, ms) {
    $("result").hidden = false;
    const st = $("status");
    st.className = "result-status";
    st.textContent = `selesai dalam ${ms < 1000 ? Math.round(ms) + " ms" : (ms / 1000).toFixed(2) + " s"}`;
    fullResults.length = 0;
    $("resultContent").innerHTML = items.map(it =>
        `<div class="res-block"><h3>${it.t}</h3>` +
        (it.M ? resultTable(it.M) : it.v !== undefined ? `<div class="scalar">${it.v}</div>` : `<p>${it.p}</p>`) +
        "</div>").join("");

    const box = $("stepsBox");
    box.hidden = steps.length === 0;
    $("stepCount").textContent = steps.length + (skipped ? ` dari ${steps.length + skipped}` : "");
    $("stepsContent").innerHTML = steps.map(([t, h]) => `<div class="step"><h4>${t}</h4>${h}</div>`).join("") +
        (skipped ? `<p class="step">${skipped} langkah tidak ditampilkan (batas ukuran atau jumlah langkah).</p>` : "");
}

function showError(msg) {
    $("result").hidden = false;
    $("status").className = "result-status err";
    $("status").textContent = "gagal";
    $("resultContent").innerHTML = `<p class="err-msg">${msg}</p>`;
    $("stepsBox").hidden = true;
}

function run() {
    const btn = $("calc"), op = $("op").value;
    btn.disabled = true;
    $("result").hidden = false;
    $("status").className = "result-status";
    $("status").textContent = "menghitung…";
    setTimeout(() => {
        const t0 = performance.now();
        try { showResult(compute(op), performance.now() - t0); }
        catch (e) { showError(e.message); }
        btn.disabled = false;
        $("result").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 30);
}

/* ---------- Event ---------- */
["A", "B"].forEach(n => {
    $("grid" + n).addEventListener("input", e => {
        const t = e.target;
        if (t.dataset.i === undefined) return;
        const v = parseFloat(t.value.replace(",", "."));
        store[n][+t.dataset.i][+t.dataset.j] = Number.isFinite(v) ? v : 0;
    });
    $("grid" + n).addEventListener("paste", e => pasteInto(n, e));
    $("grid" + n).addEventListener("keydown", e => {          // Enter / ↓ = baris berikut, ↑ = baris sebelumnya
        const t = e.target;
        if (t.dataset.i === undefined) return;
        const di = (e.key === "Enter" || e.key === "ArrowDown") ? 1 : e.key === "ArrowUp" ? -1 : 0;
        if (!di) return;
        const nx = $("grid" + n).children[(+t.dataset.i + di) * store[n][0].length + +t.dataset.j];
        if (nx) { e.preventDefault(); nx.focus(); nx.select(); }
    });
    $(n + "r").addEventListener("change", () => resize(n));
    $(n + "c").addEventListener("change", () => resize(n));
});

document.addEventListener("click", e => {
    const all = e.target.closest(".show-all");
    if (all) { toggleFull(all); return; }
    const b = e.target.closest("[data-fill]");
    if (b) { const [n, k] = b.dataset.fill.split(":"); fill(n, k); }
});

$("calc").addEventListener("click", run);

$("sampleBtn").addEventListener("click", () => {
    setMatrix("A", [[4, -1, 0], [-1, 4, -1], [0, -1, 4]]);   // matriks kekakuan sederhana
    setMatrix("B", [[2, 1, 0], [1, 3, 1], [0, 1, 2]]);
    $("op").value = "invA";
    run();
});


/* ---------- Latar aljabar linear (digambar lewat JS) ---------- */
function buildAlgebraBg() {
    const svg = $("algBg"); if (!svg) return;
    const a = 1, b = 0.5, c = 0.2, d = 0.9, OX = 800, OY = 450, U = 50, s = 3, nb = "\u00a0";
    const P = (u, v, T = true) => {
        if (T) [u, v] = [a * u + b * v, c * u + d * v];
        return [+(OX + u * U).toFixed(1), +(OY - v * U).toFixed(1)];
    };
    const line = (p, q, cls, extra = "") => `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" class="${cls}" ${extra}/>`;
    const txt = (x, y, cls, t) => `<text x="${x}" y="${y}" class="${cls}">${t}</text>`;
    let g = `<defs>
      <marker id="arR" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#ff4a54"/></marker>
      <marker id="arG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#d9bf86"/></marker></defs>`;
    for (let i = -34; i <= 34; i++) {                      // grid asli
        g += line(P(i, -30, false), P(i, 30, false), "g0") + line(P(-34, i, false), P(34, i, false), "g0");
    }
    for (let i = -34; i <= 34; i++) {                      // grid hasil transformasi A
        g += line(P(i, -30), P(i, 30), "g1") + line(P(-34, i), P(34, i), "g1");
    }
    g += line([0, OY], [1600, OY], "ax") + line([OX, 0], [OX, 900], "ax");   // sumbu
    for (let i = -15; i <= 15; i++) {
        if (!i) continue;
        const x = OX + i * U;
        g += line([x, OY - 5], [x, OY + 5], "tk");
        if (i % 2 === 0) g += txt(x, OY + 22, "lb c", i);
    }
    for (let i = -8; i <= 8; i++) {
        if (!i) continue;
        const y = OY - i * U;
        g += line([OX - 5, y], [OX + 5, y], "tk");
        if (i % 2 === 0) g += txt(OX - 12, y + 5, "lb e", i);
    }
    g += txt(1572, OY - 12, "lb big", "x") + txt(OX + 14, 24, "lb big", "y");
    const sq = [[0, 0], [s, 0], [s, s], [0, s]];
    g += `<polygon points="${sq.map(p => P(p[0], p[1], false)).join(" ")}" class="sq"/>`;   // persegi satuan
    g += `<polygon points="${sq.map(p => P(p[0], p[1])).join(" ")}" class="pg"/>`;           // jajargenjang = det(A)
    const O = [OX, OY], e1 = P(s, 0, false), e2 = P(0, s, false), A1 = P(s, 0), A2 = P(0, s), cen = P(s / 2, s / 2);
    g += line(O, e1, "vg", 'marker-end="url(#arG)"') + line(O, e2, "vg", 'marker-end="url(#arG)"');
    g += line(O, A1, "vr", 'marker-end="url(#arR)"') + line(O, A2, "vr", 'marker-end="url(#arR)"');
    g += txt(e1[0] + 8, e1[1] + 20, "lb gd", "e₁") + txt(e2[0] - 34, e2[1] + 6, "lb gd", "e₂");
    g += txt(A1[0] + 8, A1[1] - 8, "lb rd", "Ae₁") + txt(A2[0] + 10, A2[1] - 4, "lb rd", "Ae₂");
    g += txt(cen[0], cen[1], "lb mid", "det(A)");
    const v1 = P(-12, -3.6, false), v2 = P(12, 3.6, false);                                  // vektor eigen
    g += line(v1, v2, "eig") + txt(v2[0] - 170, v2[1] + 34, "lb gd", "Av = λv");
    const mat = (x, y, rows) => rows.map((t, k) => txt(x, y + k * 34, "mw", t)).join("");  // matriks samar
    g += mat(40, 760, [`⎡${nb}4${nb}−1${nb}${nb}0${nb}⎤`, `⎢${nb}−1${nb}4${nb}−1${nb}⎥`, `⎣${nb}${nb}0${nb}−1${nb}4${nb}⎦`]);
    g += mat(1180, 110, [`⎡${nb}a₁₁${nb}a₁₂${nb}⋯${nb}⎤`, `⎢${nb}a₂₁${nb}a₂₂${nb}⋯${nb}⎥`, `⎣${nb}${nb}⋮${nb}${nb}${nb}⋮${nb}${nb}⋱${nb}⎦`]);
    svg.innerHTML = g;
}

/* ---------- Mulai ---------- */
buildAlgebraBg();
setMatrix("A", [[1, 2], [3, 4]]);
setMatrix("B", [[5, 6], [7, 8]]);
