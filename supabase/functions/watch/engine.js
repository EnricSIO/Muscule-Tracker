// Fichier généré par scripts/build-watch-fn.mjs depuis src/engine/ : ne pas modifier à la main.
// src/engine/util.ts
/** Identifiant court aléatoire. */
const uid = () => Math.random().toString(36).slice(2, 10);
/** Vrai si x est un nombre fini (et l'indique au typage). */
const isNum = (x) => typeof x === "number" && Number.isFinite(x);
Object.freeze(Object.fromEntries(Object.keys({
	chest: "Pectoraux",
	lats: "Dorsaux",
	upperback: "Haut du dos",
	frontdelts: "Épaules avant",
	sidedelts: "Épaules latérales",
	reardelts: "Épaules arrière",
	biceps: "Biceps",
	triceps: "Triceps",
	quads: "Quadriceps",
	hams: "Ischios",
	glutes: "Fessiers",
	calves: "Mollets",
	abs: "Abdos"
}).map((m) => [m, 0])));
const EXERCISE_LIBRARY = [
	[
		/leg ?curl|curl (allong|assis|ischio)|ischio|nordic/i,
		"hams",
		[],
		"isolation"
	],
	[
		/leg ?ext|extension (des )?(jambes|quadri)|sissy/i,
		"quads",
		[],
		"isolation"
	],
	[
		/roumain|jambes tendues|rdl|good ?morning/i,
		"hams",
		["glutes"],
		"compound"
	],
	[
		/(soulev|deadlift).*(trap|hex)|(trap|hex).?bar/i,
		"glutes",
		[
			"quads",
			"hams",
			"upperback"
		],
		"compound"
	],
	[
		/soulev|deadlift|\bsdt\b/i,
		"glutes",
		["hams", "upperback"],
		"compound"
	],
	[
		/hip ?thrust|pont fessier|glute/i,
		"glutes",
		[],
		"compound"
	],
	[
		/lombaire|hyperext|extension (de|des) hanche/i,
		"glutes",
		["hams"],
		"compound"
	],
	[
		/squat|presse|leg ?press|hack|fente|lunge|bulgare|step/i,
		"quads",
		["glutes"],
		"compound"
	],
	[
		/mollet|calf|calves/i,
		"calves",
		[],
		"isolation"
	],
	[
		/écart|ecart|fly|pec ?deck|butterfly|cross/i,
		"chest",
		[],
		"isolation"
	],
	[
		/dips/i,
		"chest",
		["triceps", "frontdelts"],
		"compound"
	],
	[
		/développé (couché|incliné|décliné|haltères)|developpe (couche|incline)|bench|pompes? (?!piqu)|^pompes?$|push.?up|chest press/i,
		"chest",
		["triceps", "frontdelts"],
		"compound"
	],
	[
		/militaire|overhead|ohp|développé (assis|épaule)|arnold|shoulder press|pompes? piqu|pike|handstand/i,
		"frontdelts",
		["triceps", "sidedelts"],
		"compound"
	],
	[
		/(élévation|elevation)s? (frontale|avant)|front raise/i,
		"frontdelts",
		[],
		"isolation"
	],
	[
		/oiseau|rear delt|face ?pull|arrière d.épaule|reverse fly/i,
		"reardelts",
		["upperback"],
		"isolation"
	],
	[
		/traction|pull.?up|chin|tirage (vertical|poitrine|nuque|prise)|pull.?down|^tirage$/i,
		"lats",
		["biceps", "upperback"],
		"compound"
	],
	[
		/rowing (haltère|unilat|kroc)|row (one|single)|rowing.*(serrée|supination|neutre)|tirage horizontal.*serr/i,
		"lats",
		["upperback", "biceps"],
		"compound"
	],
	[
		/rowing|row\b|rameur|tirage horizontal|tbar|t-bar|rowing inversé|inverted/i,
		"upperback",
		[
			"lats",
			"reardelts",
			"biceps"
		],
		"compound"
	],
	[
		/élévation|elevation|lateral|latéral|y.?raise/i,
		"sidedelts",
		[],
		"isolation"
	],
	[
		/pull.?over/i,
		"lats",
		[],
		"isolation"
	],
	[
		/shrug|haussement/i,
		"upperback",
		[],
		"isolation"
	],
	[
		/curl|biceps/i,
		"biceps",
		[],
		"isolation"
	],
	[
		/triceps|barre au front|skull|pushdown|kick.?back|extension/i,
		"triceps",
		[],
		"isolation"
	],
	[
		/crunch|gainage|planche|abdo|relevé|releve|ab ?wheel|roulette/i,
		"abs",
		[],
		"isolation"
	]
];
/** Exercices au poids du corps (lestables) : part du poids du corps déplacée. */
function inferBodyweight(name) {
	const n = name || "";
	if (/traction|pull.?up|chin|dips|muscle.?up/i.test(n)) return 1;
	if (/pompe|push.?up/i.test(n)) return .65;
	return 0;
}
function inferExercise(name) {
	for (const [re, primary, secondary, type] of EXERCISE_LIBRARY) if (re.test(name || "")) return {
		muscles: [primary, ...secondary],
		type
	};
	return null;
}
function repsK(ex) {
	return ex?.name && /presse\s*(à|a)?\s*cuisses|leg\s*press/i.test(ex.name) ? 48 : 35;
}
const sci = {
	round(x, step) {
		const s = step > 0 ? step : 2.5;
		return Math.round(x / s) * s;
	},
	mean(a) {
		return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
	},
	clamp(x, lo, hi) {
		return Math.min(hi, Math.max(lo, x));
	},
	fmt(n) {
		return (Math.round(n * 100) / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
	},
	e1rm(w, reps, rir, k = 35) {
		return w > 0 && reps > 0 ? w * (1 + (reps + (rir || 0)) / k) : 0;
	},
	loadFor(e1, reps, rir, k = 35) {
		return e1 / (1 + (reps + rir) / k);
	}
};
function exerciseType(ex) {
	return ex.type || inferExercise(ex.name)?.type || "compound";
}
/** RIR cible : 2 sur les polyarticulaires (3 en objectif force), 1 sur l'isolation. */
function targetRir(ex, settings) {
	if (isNum(ex.rir)) return ex.rir;
	if (!(exerciseType(ex) === "compound")) return 1;
	return settings.goal === "strength" ? 3 : 2;
}
/** Repos conseillé si non précisé. */
function defaultRest(ex) {
	return exerciseType(ex) === "compound" ? 150 : 90;
}
/**
* Repos APRÈS une série de cet exercice.
* Dans un superset, c'est le repos avant l'exercice suivant du superset :
* 0 = enchaîner, sinon superset "alterné" (A → repos → B → repos → A…).
*/
function restAfter(ex, fallback) {
	if (isNum(ex.rest)) return ex.rest;
	if (ex.superset) return 0;
	return fallback ?? defaultRest(ex);
}
/**
* RIR d'une série pour les calculs : 0 si poussée à l'échec, la cible `q` si non noté.
* Le biais personnel de RIR (calibration) est appliqué avant, par `adjust`.
*/
const setRir = (s, q) => {
	if (s.fail) return 0;
	return isNum(s.rir) ? Math.max(0, s.rir) : q;
};
/**
* Calibration : sur une série poussée à l'échec, la personne estime son RIR en arrivant à `at` reps.
* RIR réel = reps totales − at. Biais = réel − estimé (médiane, rétrécie vers 0 tant qu'il y a peu de mesures).
*/
function computeRirBias(samples) {
	const vals = samples.flatMap((x) => isNum(x.est) && isNum(x.at) && x.reps >= x.at ? [x.reps - x.at - x.est] : []);
	if (!vals.length) return {
		bias: 0,
		raw: 0,
		n: 0
	};
	vals.sort((a, b) => a - b);
	const mid = Math.floor(vals.length / 2);
	const med = vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
	const shrunk = med * (vals.length / (vals.length + 2));
	return {
		bias: vals.length >= 2 ? Math.round(sci.clamp(shrunk, -2, 3) * 2) / 2 : 0,
		raw: med,
		n: vals.length
	};
}
const workSets = (entry) => {
	const w = Math.max(...entry.sets.map((s) => s.weight));
	return {
		w,
		sets: entry.sets.filter((s) => s.weight === w)
	};
};
/**
* Juge une séance passée. Seules les `planned` premières séries comptent : si la séance d'avant
* en avait plus (même exercice dans une séance plus chargée), les dernières, faites sous la fatigue,
* ne doivent pas freiner une séance qui en prévoit moins.
*/
function judge(entry, ex, planned, q) {
	const { w, sets } = workSets(entry);
	const work = sets.slice(0, planned);
	const reps = work.map((s) => s.reps);
	const effort = work.filter((s) => !s.fail);
	const reported = effort.some((s) => isNum(s.rir));
	const avgRir = effort.length ? sci.mean(effort.map((s) => setRir(s, q))) : q;
	const allTop = work.length >= planned && work.every((s) => s.reps >= ex.repMax);
	const failed = work.length < planned || work.some((s, i) => s.reps < ex.repMin - (i > 0 ? 1 : 0));
	return {
		w,
		work,
		reps,
		reported,
		avgRir,
		allTop,
		failed,
		hard: failed || reported && avgRir < q - 1
	};
}
/** 1RM estimé d'une séance, en tenant compte des reps en réserve. */
function entryE1(entry, q, k = 35) {
	return Math.max(0, ...entry.sets.map((s) => sci.e1rm(s.weight, s.reps, setRir(s, q), k)));
}
/** 1RM lissé sur les 3 dernières séances (pondération 60/25/15) pour limiter le bruit d'un jour. */
function smoothedE1(hist, q, k = 35) {
	const vals = hist.slice(0, 3).map((h) => entryE1(h.entry, q, k)).filter((v) => v > 0);
	if (!vals.length) return 0;
	const wts = [
		.6,
		.25,
		.15
	];
	let s = 0;
	let t = 0;
	vals.forEach((v, i) => {
		s += v * wts[i];
		t += wts[i];
	});
	return s / t;
}
/**
* @param ex       exercice du programme
* @param hist     [{ session, entry }] plus récent d'abord
* @param settings réglages (goal…)
* @returns { weight, reps[], rir, kind, msg, why, refs[] }
*/
/**
* Historique prêt pour les calculs :
* - `off` : poids du corps ajouté aux charges (exercices lestés : on calcule sur la charge totale) ;
* - `bias` : biais personnel de RIR mesuré par calibration (+ = la personne sous-estime ses reps
*   en réserve), ajouté aux RIR notés. Une série à l'échec reste à 0.
*/
function adjust(hist, off, bias = 0) {
	if (!off && !bias) return hist;
	return hist.map((h) => ({
		...h,
		entry: {
			...h.entry,
			sets: h.entry.sets.map((s) => adjustSet(s, off, bias))
		}
	}));
}
const adjustSet = (s, off, bias = 0) => ({
	...s,
	weight: s.weight + off,
	...bias && isNum(s.rir) && !s.fail ? { rir: Math.max(0, s.rir + bias) } : {}
});
/**
* Pour les exercices lestés, `off` = poids du corps × part déplacée : tous les calculs
* se font sur la charge totale (poids du corps + lest), puis on renvoie le lest.
*/
function scienceTarget(ex, hist, settings, off = 0, bias = 0) {
	const t = scienceCore(ex, adjust(hist, off, bias), settings, off);
	return {
		...t,
		weight: Math.max(0, Math.round((t.weight - off) * 100) / 100)
	};
}
/** Séries prévues lors d'une séance passée (le nombre de séries a pu changer depuis). */
function setsPlanned(ex, date) {
	const n = Math.max(1, ex.sets | 0);
	const c = ex.setsChange;
	return c && isNum(date) && date < c.at ? Math.max(1, Math.min(n, c.before)) : n;
}
function scienceCore(ex, hist, settings, off) {
	const n = Math.max(1, ex.sets | 0);
	const q = targetRir(ex, settings);
	const step = ex.increment > 0 ? ex.increment : 0;
	const R = (x) => Math.max(off, off + sci.round(x - off, step || 2.5));
	const kg = (x) => off ? `${sci.fmt(Math.max(0, x - off))} kg de lest` : `${sci.fmt(x)} kg`;
	const rmNote = off ? ", poids du corps compris" : "";
	const fill = (r) => Array(n).fill(r);
	const base = { rir: q };
	if (!hist.length) return {
		...base,
		weight: (ex.startWeight || 0) + off,
		reps: fill(ex.repMin),
		kind: "start",
		msg: `Première séance : choisis une charge qui te laisse ~${q} rep${q > 1 ? "s" : ""} en réserve à ${ex.repMin} reps.`,
		why: `Le RIR (répétitions en réserve) que tu notes après chaque série permet à l'app de calibrer ta charge dès la séance suivante. Viser ${q} RIR donne un stimulus efficace sans accumuler une fatigue inutile.`,
		refs: [
			"zourdos2016",
			"helms2016",
			"refalo2023"
		]
	};
	const last = hist[0].entry;
	const { w, reps, reported, avgRir, allTop, failed, hard } = judge(last, ex, setsPlanned(ex, hist[0].session?.date), q);
	const did = (i) => reps[i] ?? reps[reps.length - 1] ?? ex.repMin;
	const easyGap = sci.mean(reps) > 12 ? 3 : 2;
	const rirTxt = reported ? `RIR moyen ${sci.fmt(Math.round(avgRir * 10) / 10)}` : "RIR non noté";
	if (!(w > 0) || !step) {
		if (allTop && avgRir >= q - .5) return {
			...base,
			weight: w,
			reps: fill(ex.repMax),
			kind: "max",
			msg: `Haut de fourchette atteint (${rirTxt}) : ajoute du lest ou monte la fourchette de reps.`,
			why: "Au poids du corps, la surcharge progressive passe par plus de reps jusqu'au haut de la fourchette, puis par du lest ou une variante plus dure.",
			refs: ["schoenfeld2017load"]
		};
		const add = reported && avgRir >= q + easyGap ? 2 : 1;
		return {
			...base,
			weight: w,
			reps: Array.from({ length: n }, (_, i) => Math.min(ex.repMax, did(i) + (failed ? 0 : add))),
			kind: failed ? "retry" : "reps",
			msg: failed ? "Pas encore le bas de la fourchette partout : on consolide." : `+${add} rep${add > 1 ? "s" : ""} par série (${rirTxt}).`,
			why: "Progression par répétitions : chaque rep supplémentaire à effort égal traduit un gain de force.",
			refs: ["helms2016"]
		};
	}
	const K = repsK(ex);
	const est = smoothedE1(hist, q, K);
	const lastE1 = entryE1(last, q, K);
	if (ex.rangeChangedAt && hist[0].session && hist[0].session.date < ex.rangeChangedAt && step && w > 0) {
		const nw = R(sci.loadFor(est, ex.repMin, q, K));
		return {
			...base,
			weight: nw,
			reps: fill(ex.repMin),
			kind: "reset",
			msg: `Nouvelle fourchette ${ex.repMin}–${ex.repMax} : ${kg(nw)} × ${ex.repMin}, calculé depuis ton 1RM estimé.`,
			why: `La fourchette de reps ou l'effort visé ont changé (réglage, ou relance après un plateau) : la force acquise est conservée. La charge est déduite de ton 1RM estimé (${sci.fmt(Math.round(est))} kg${rmNote}) pour ${ex.repMin} reps à ~${q} RIR : pas besoin de recommencer à zéro.`,
			refs: ["schoenfeld2017load", "kassiano2022"]
		};
	}
	if (!failed && reported && avgRir >= q + easyGap) {
		const r = allTop ? ex.repMin : sci.clamp(Math.round(sci.mean(reps)), ex.repMin, ex.repMax);
		let nw = R(sci.loadFor(lastE1, r, q, K));
		nw = Math.max(w + step, Math.min(nw, R(w * 1.1)));
		return {
			...base,
			weight: nw,
			reps: fill(r),
			kind: "up",
			msg: `Trop facile (${rirTxt} pour ${q} visé) → ${kg(nw)} × ${r}.`,
			why: `Tes séries ont fini loin de l'échec. Les études montrent que les séries efficaces finissent à environ 0–3 reps de l'échec. La nouvelle charge est calculée depuis ton 1RM estimé (${sci.fmt(Math.round(lastE1))} kg${rmNote}, en comptant les reps en réserve) pour ${r} reps à ${q} RIR, avec une hausse plafonnée à +10 %.`,
			refs: [
				"refalo2023",
				"robinson2024",
				"epley1985",
				...easyGap > 2 ? ["halperin2022"] : []
			]
		};
	}
	if (allTop && avgRir >= q - .5) {
		let nw = R(sci.loadFor(est, ex.repMin, q, K));
		nw = Math.max(w + step, Math.min(nw, Math.max(w + step, R(w * 1.1))));
		return {
			...base,
			weight: nw,
			reps: fill(ex.repMin),
			kind: "up",
			msg: `${ex.repMax} reps partout (${rirTxt}) → ${kg(nw)} × ${ex.repMin}.`,
			why: `Double progression : tu as atteint le haut de la fourchette, on monte la charge et on repart à ${ex.repMin} reps. Plutôt qu'un incrément fixe, la charge est calculée pour que ${ex.repMin} reps te laissent ~${q} RIR, à partir de ton 1RM estimé lissé sur tes 3 dernières séances (${sci.fmt(Math.round(est))} kg${rmNote}).`,
			refs: ["helms2016", "epley1985"]
		};
	}
	if (allTop) return {
		...base,
		weight: w,
		reps: fill(ex.repMax),
		kind: "retry",
		msg: `${ex.repMax} reps partout mais plus dur que prévu (${rirTxt} pour ${q} visé) → même charge, on consolide.`,
		why: `Tu as atteint le haut de la fourchette, mais avec moins de reps en réserve que la cible. Monter maintenant te ferait travailler trop près de l'échec. Quand ${ex.repMax} reps passeront à ~${q} RIR, la charge augmentera.`,
		refs: ["helms2016", "robinson2024"]
	};
	if (hard) {
		let struggles = 0;
		for (const h of hist) {
			const v = judge(h.entry, ex, setsPlanned(ex, h.session?.date), q);
			if (v.w !== w || !v.hard) break;
			struggles++;
		}
		const fitted = R(sci.loadFor(est, ex.repMin, q, K));
		if (struggles >= 2 || fitted <= w - 2 * step) {
			let nw = Math.min(fitted, w - step);
			nw = Math.max(nw, R(w * .85));
			return {
				...base,
				weight: nw,
				reps: fill(ex.repMin),
				kind: "down",
				msg: `${struggles >= 2 ? `${struggles} séances difficiles` : "Charge trop lourde"} à ${kg(w)} → ${kg(nw)} pour repartir.`,
				why: `Rester bloqué sur une charge trop lourde fait accumuler les séries à l'échec : plus de fatigue, sans gain de force supplémentaire. La charge est recalée sur ton niveau réel estimé (${sci.fmt(Math.round(est))} kg de 1RM${rmNote}) pour que ${ex.repMin} reps te laissent ~${q} RIR.`,
				refs: ["robinson2024", "helms2016"]
			};
		}
		return {
			...base,
			weight: w,
			reps: Array.from({ length: n }, (_, i) => sci.clamp(did(i), ex.repMin, ex.repMax)),
			kind: "retry",
			msg: `Séance dure (${failed ? "reps sous la fourchette" : rirTxt}) → même charge, on consolide.`,
			why: "Une mauvaise séance isolée est souvent liée à la forme du jour (sommeil, stress). On garde la charge ; si ça se répète, l'app la baissera.",
			refs: ["helms2016"]
		};
	}
	const add = reported && avgRir >= q + easyGap - 1 ? 2 : 1;
	return {
		...base,
		weight: w,
		reps: Array.from({ length: n }, (_, i) => Math.min(ex.repMax, did(i) + add)),
		kind: "reps",
		msg: `Même charge, +${add} rep${add > 1 ? "s" : ""} par série (${rirTxt}).`,
		why: `Surcharge progressive par les répétitions : à charge égale, faire plus de reps au même RIR, c'est être plus fort. Arrivé à ${ex.repMax} reps partout, la charge sera recalculée à la hausse.${add > 1 ? " Tu avais de la marge (RIR au-dessus de la cible) : +2 reps." : ""}`,
		refs: ["helms2016", "zourdos2016"]
	};
}
/** Tendance d'un exercice : 'up' | 'flat' | 'down' | null, et semaines de plateau. */
function exerciseTrend(hist, q) {
	if (hist.length < 3) return null;
	const vals = hist.map((h) => ({
		t: h.session.date,
		v: entryE1(h.entry, q)
	})).filter((x) => x.v > 0);
	if (vals.length < 3) return null;
	const latest = vals[0].v;
	const prevBest = Math.max(...vals.slice(1, 4).map((x) => x.v));
	const down = latest < prevBest * .95 && vals[1].v < Math.max(...vals.slice(2, 5).map((x) => x.v), 0) * .97;
	let lastBestIdx = 0;
	const allBest = Math.max(...vals.map((x) => x.v));
	for (let i = vals.length - 1; i >= 0; i--) if (vals[i].v >= allBest * .999) lastBestIdx = i;
	const weeks = (vals[0].t - vals[lastBestIdx].t) / 6048e5;
	const plateau = lastBestIdx >= 3 && weeks >= 3;
	return {
		trend: down ? "down" : latest > prevBest * 1.005 ? "up" : "flat",
		plateauWeeks: plateau ? Math.floor(weeks) : 0
	};
}
// src/engine/generator.ts
const EXDB = {
	squat: [
		{
			name: "Hack squat",
			muscles: ["quads", "glutes"],
			equip: "gym",
			stab: 3,
			inc: 5,
			note: "Pieds au milieu de la plateforme. Descends le plus bas possible, genoux vers l'avant, puis pousse sans verrouiller."
		},
		{
			name: "Presse à cuisses",
			muscles: ["quads", "glutes"],
			equip: "gym",
			stab: 3,
			inc: 5,
			note: "Pieds au milieu du plateau, largeur d'épaules. Descends le plus bas possible sans décoller le bassin du dossier."
		},
		{
			name: "Squat à la Smith",
			muscles: ["quads", "glutes"],
			equip: "gym",
			stab: 3,
			inc: 2.5,
			note: "Pieds un peu devant la barre. Descends au moins à la parallèle, buste gainé."
		},
		{
			name: "Squat bulgare",
			muscles: ["quads", "glutes"],
			equip: "db",
			stab: 1,
			trend: true,
			inc: 2,
			note: "Pied arrière posé sur un banc, haltères en main. Descends jusqu'à ce que le genou arrière frôle le sol.",
			refs: ["wolf2023"]
		},
		{
			name: "Goblet squat",
			muscles: ["quads", "glutes"],
			equip: "db",
			stab: 2,
			inc: 2,
			note: "Haltère tenu contre la poitrine. Descends le plus bas possible en gardant le buste droit."
		},
		{
			name: "Squat barre",
			muscles: ["quads", "glutes"],
			equip: "gym",
			stab: 1,
			axial: true,
			main: true,
			inc: 2.5,
			note: "Barre sur les trapèzes, buste gainé. Descends au moins à la parallèle, plus bas si ta mobilité le permet.",
			refs: ["kubo2019"]
		},
		{
			name: "Squat bulgare (poids du corps)",
			muscles: ["quads", "glutes"],
			equip: "bw",
			stab: 1,
			inc: 0,
			note: "Pied arrière posé sur un banc. Descends en 3 s jusqu'à ce que le genou arrière frôle le sol. Ajoute un sac lesté pour progresser."
		}
	],
	hinge: [
		{
			name: "Soulevé de terre roumain",
			muscles: ["hams", "glutes"],
			equip: "gym",
			stab: 2,
			inc: 2.5,
			note: "Genoux à peine fléchis, dos neutre. Pousse les hanches en arrière jusqu'à sentir l'étirement des ischios, barre près des jambes."
		},
		{
			name: "Soulevé de terre roumain haltères",
			muscles: ["hams", "glutes"],
			equip: "db",
			stab: 2,
			inc: 2,
			note: "Genoux à peine fléchis, dos neutre. Pousse les hanches en arrière jusqu'à sentir l'étirement des ischios."
		},
		{
			name: "Extension de hanche à 45°",
			muscles: ["hams", "glutes"],
			equip: "gym",
			stab: 3,
			inc: 2.5,
			note: "Bassin juste au bord du coussin. Descends en pliant les hanches, puis remonte en serrant les fessiers. Tiens un disque pour progresser."
		},
		{
			name: "Hip thrust",
			muscles: ["glutes"],
			equip: "gym",
			stab: 2,
			inc: 2.5,
			note: "Haut du dos sur un banc, barre sur les hanches (avec une mousse). Monte jusqu'à l'alignement épaules-hanches-genoux, pause 1 s, menton rentré.",
			refs: ["plotkin2023"]
		},
		{
			name: "Hip thrust haltère",
			muscles: ["glutes"],
			equip: "db",
			stab: 2,
			inc: 2,
			note: "Haut du dos sur un banc, haltère sur les hanches. Monte jusqu'à l'alignement épaules-hanches-genoux, pause 1 s."
		},
		{
			name: "Soulevé de terre",
			muscles: [
				"glutes",
				"hams",
				"upperback"
			],
			equip: "gym",
			stab: 1,
			axial: true,
			main: true,
			inc: 2.5,
			note: "Barre au-dessus du milieu du pied, dos neutre. Pousse le sol avec les jambes en gardant la barre collée aux jambes."
		},
		{
			name: "Soulevé de terre roumain unijambe",
			muscles: ["hams", "glutes"],
			equip: "bw",
			stab: 1,
			inc: 0,
			note: "Une jambe tendue vers l'arrière, dos neutre. Penche-toi jusqu'à l'étirement des ischios de la jambe d'appui. Tiens une charge pour progresser."
		}
	],
	glute_iso: [
		{
			name: "Hip thrust",
			muscles: ["glutes"],
			equip: "gym",
			type: "compound",
			stab: 2,
			inc: 2.5,
			note: "Haut du dos sur un banc, barre sur les hanches (avec une mousse). Monte jusqu'à l'alignement épaules-hanches-genoux, pause 1 s, menton rentré.",
			refs: ["plotkin2023"]
		},
		{
			name: "Abduction de hanche à la machine",
			muscles: ["glutes"],
			equip: "gym",
			inc: 2.5,
			hiRep: true,
			note: "Buste penché vers l'avant, mains sur la machine. Écarte les genoux le plus loin possible, retour contrôlé."
		},
		{
			name: "Hip thrust haltère",
			muscles: ["glutes"],
			equip: "db",
			type: "compound",
			stab: 2,
			inc: 2,
			note: "Haut du dos sur un banc, haltère sur les hanches. Monte jusqu'à l'alignement épaules-hanches-genoux, pause 1 s."
		},
		{
			name: "Pont fessier unijambe",
			muscles: ["glutes"],
			equip: "bw",
			inc: 0,
			note: "Allongé sur le dos, un pied au sol. Pousse dans le talon pour monter le bassin, pause 2 s en haut."
		}
	],
	hams_iso: [
		{
			name: "Leg curl assis",
			muscles: ["hams"],
			equip: "gym",
			trend: true,
			inc: 2.5,
			note: "Cuisses bien bloquées sous le boudin. Plie les genoux au maximum, puis remonte lentement jusqu'à la jambe tendue.",
			refs: ["maeo2021"]
		},
		{
			name: "Leg curl allongé",
			muscles: ["hams"],
			equip: "gym",
			inc: 2.5,
			note: "Bassin plaqué au banc. Ramène les talons vers les fesses, retour lent jusqu'à la jambe tendue."
		},
		{
			name: "Leg curl glissé",
			muscles: ["hams"],
			equip: "bw",
			inc: 0,
			note: "Allongé sur le dos, talons sur une serviette ou des patins, bassin levé. Ramène les talons vers les fesses, puis repousse lentement."
		},
		{
			name: "Nordic curl (ischios)",
			muscles: ["hams"],
			equip: "bw",
			lvl: 1,
			inc: 0,
			note: "Genoux sur un tapis, chevilles bloquées. Descends le buste le plus lentement possible, rattrape-toi avec les mains."
		}
	],
	quads_iso: [
		{
			name: "Leg extension",
			muscles: ["quads"],
			equip: "gym",
			trend: true,
			inc: 2.5,
			note: "Dossier incliné vers l'arrière, genoux alignés avec l'axe de la machine. Monte jusqu'à la jambe tendue. En fin de série, ajoute des demi-répétitions côté genou plié.",
			refs: [
				"zabaleta2021",
				"pedrosa2022",
				"partials2025"
			]
		},
		{
			name: "Fentes arrière haltères",
			muscles: ["quads", "glutes"],
			equip: "db",
			type: "compound",
			stab: 1,
			inc: 2,
			note: "Haltères en main. Grand pas en arrière, descends jusqu'à ce que le genou arrière frôle le sol."
		},
		{
			name: "Sissy squat",
			muscles: ["quads"],
			equip: "bw",
			lvl: 1,
			inc: 0,
			note: "Tiens un support, monte sur la pointe des pieds. Pousse les genoux vers l'avant et penche le buste en arrière, puis remonte."
		},
		{
			name: "Fentes arrière",
			muscles: ["quads", "glutes"],
			equip: "bw",
			type: "compound",
			stab: 1,
			inc: 0,
			note: "Grand pas en arrière, descends en 3 s jusqu'à ce que le genou arrière frôle le sol."
		}
	],
	calves: [
		{
			name: "Mollets debout à la machine",
			muscles: ["calves"],
			equip: "gym",
			trend: true,
			inc: 5,
			hiRep: true,
			note: "Genoux tendus, avant des pieds au bord de la marche. Descends talons au plus bas (pause 2 s), puis monte sur la pointe.",
			refs: ["kinoshita2023", "kassiano2023"]
		},
		{
			name: "Mollets à la presse",
			muscles: ["calves"],
			equip: "gym",
			trend: true,
			inc: 5,
			hiRep: true,
			note: "Genoux tendus, avant des pieds au bas du plateau. Laisse les talons descendre au maximum, puis pousse sur la pointe.",
			refs: ["kinoshita2023", "kassiano2023"]
		},
		{
			name: "Mollets debout",
			muscles: ["calves"],
			equip: "bw",
			trend: true,
			inc: 2.5,
			hiRep: true,
			note: "Sur une marche, une jambe à la fois, genou tendu. Talon au plus bas (pause 2 s), puis monte sur la pointe. Haltère en main pour progresser.",
			refs: ["kinoshita2023", "kassiano2023"]
		}
	],
	abs: [
		{
			name: "Crunch à la poulie",
			muscles: ["abs"],
			equip: "gym",
			inc: 2.5,
			hiRep: true,
			note: "À genoux face à la poulie, corde derrière la tête. Enroule la colonne vers le bassin, hanches fixes."
		},
		{
			name: "Relevé de jambes suspendu",
			muscles: ["abs"],
			equip: "bw",
			inc: 0,
			hiRep: true,
			note: "Suspendu à la barre. Monte les jambes en enroulant le bassin, sans balancer."
		},
		{
			name: "Roulette abdominale",
			muscles: ["abs"],
			equip: "bw",
			lvl: 1,
			inc: 0,
			note: "À genoux, bassin rentré. Avance la roue aussi loin que possible sans creuser le dos, puis reviens."
		}
	],
	hpush: [
		{
			name: "Chest press machine",
			muscles: [
				"chest",
				"triceps",
				"frontdelts"
			],
			equip: "gym",
			stab: 3,
			inc: 5,
			note: "Siège réglé pour avoir les poignées au milieu de la poitrine. Laisse les mains revenir loin vers l'arrière, puis pousse."
		},
		{
			name: "Développé incliné haltères",
			muscles: [
				"chest",
				"frontdelts",
				"triceps"
			],
			equip: "db",
			stab: 2,
			inc: 2,
			note: "Banc à ~30°, omoplates serrées. Descends les haltères jusqu'à l'étirement des pectoraux, puis pousse."
		},
		{
			name: "Développé couché",
			muscles: [
				"chest",
				"triceps",
				"frontdelts"
			],
			equip: "gym",
			stab: 2,
			main: true,
			inc: 2.5,
			note: "Omoplates serrées, pieds au sol. Descends la barre jusqu'à toucher le bas des pectoraux, puis pousse."
		},
		{
			name: "Développé couché haltères",
			muscles: [
				"chest",
				"triceps",
				"frontdelts"
			],
			equip: "db",
			stab: 2,
			inc: 2,
			note: "Omoplates serrées. Descends les haltères un peu sous la ligne de la poitrine, puis pousse."
		},
		{
			name: "Pompes déficit",
			muscles: [
				"chest",
				"triceps",
				"frontdelts"
			],
			equip: "bw",
			stab: 2,
			trend: true,
			bw: .65,
			inc: 0,
			note: "Mains sur des poignées ou des haltères, corps gainé. Descends la poitrine plus bas que les mains, puis pousse.",
			refs: ["wolf2023", "ebben2011"]
		},
		{
			name: "Dips",
			muscles: [
				"chest",
				"triceps",
				"frontdelts"
			],
			equip: "bw",
			stab: 1,
			lvl: 1,
			bw: 1,
			inc: 2.5,
			note: "Buste penché vers l'avant. Descends jusqu'à l'étirement des pectoraux, puis pousse. Ajoute une ceinture lestée pour progresser."
		}
	],
	vpush: [
		{
			name: "Développé épaules machine",
			muscles: [
				"frontdelts",
				"triceps",
				"sidedelts"
			],
			equip: "gym",
			stab: 3,
			inc: 2.5,
			note: "Siège réglé pour avoir les poignées à hauteur d'oreilles. Dos contre le dossier, pousse vers le haut."
		},
		{
			name: "Développé épaules haltères",
			muscles: [
				"frontdelts",
				"triceps",
				"sidedelts"
			],
			equip: "db",
			stab: 2,
			inc: 2,
			note: "Assis, dossier presque vertical. Descends les haltères à hauteur d'oreilles, puis pousse."
		},
		{
			name: "Développé militaire",
			muscles: [
				"frontdelts",
				"triceps",
				"sidedelts"
			],
			equip: "gym",
			stab: 1,
			axial: true,
			main: true,
			inc: 2.5,
			note: "Debout, fessiers et abdos serrés. Pousse la barre au-dessus de la tête, tête qui passe sous la barre."
		},
		{
			name: "Pompes piquées (pike)",
			muscles: [
				"frontdelts",
				"triceps",
				"sidedelts"
			],
			equip: "bw",
			stab: 2,
			inc: 0,
			note: "Hanches hautes, corps en V. Descends la tête vers le sol entre les mains, puis pousse. Surélève les pieds pour progresser."
		}
	],
	hpull: [
		{
			name: "Rowing machine appui poitrine",
			muscles: [
				"upperback",
				"lats",
				"reardelts",
				"biceps"
			],
			equip: "gym",
			stab: 3,
			inc: 5,
			note: "Poitrine contre l'appui. Laisse les épaules partir vers l'avant, puis tire les coudes vers l'arrière."
		},
		{
			name: "Tirage horizontal poulie",
			muscles: [
				"upperback",
				"lats",
				"reardelts",
				"biceps"
			],
			equip: "gym",
			stab: 3,
			inc: 2.5,
			note: "Assis, dos droit. Laisse les épaules partir vers l'avant, puis tire la poignée vers le ventre en serrant les omoplates."
		},
		{
			name: "Rowing poitrine appuyée",
			muscles: [
				"upperback",
				"lats",
				"reardelts",
				"biceps"
			],
			equip: "db",
			stab: 2,
			inc: 2,
			note: "Buste à plat ventre sur un banc incliné. Laisse les bras pendre, puis tire les coudes vers l'arrière."
		},
		{
			name: "Rowing haltère unilatéral",
			muscles: [
				"lats",
				"upperback",
				"biceps"
			],
			equip: "db",
			stab: 2,
			inc: 2,
			note: "Main et genou sur le banc. Laisse le bras pendre, puis tire le coude vers la hanche."
		},
		{
			name: "Rowing barre",
			muscles: [
				"upperback",
				"lats",
				"reardelts",
				"biceps"
			],
			equip: "gym",
			stab: 1,
			axial: true,
			main: true,
			inc: 2.5,
			note: "Buste penché à ~45°, dos neutre. Tire la barre vers le nombril."
		},
		{
			name: "Rowing inversé",
			muscles: [
				"upperback",
				"lats",
				"reardelts",
				"biceps"
			],
			equip: "bw",
			stab: 2,
			bw: .6,
			inc: 0,
			note: "Sous une barre, corps gainé. Tire la poitrine vers la barre. Surélève les pieds pour progresser."
		},
		{
			name: "Rowing inversé prise large",
			muscles: [
				"upperback",
				"reardelts",
				"lats"
			],
			equip: "bw",
			stab: 2,
			bw: .6,
			inc: 0,
			note: "Sous une barre, mains écartées, coudes à 90°. Tire la poitrine vers la barre."
		}
	],
	vpull: [
		{
			name: "Tirage vertical",
			muscles: [
				"lats",
				"biceps",
				"upperback"
			],
			equip: "gym",
			stab: 3,
			inc: 2.5,
			note: "Cuisses bloquées. Laisse les bras se tendre en haut, puis tire les coudes vers les hanches."
		},
		{
			name: "Tractions",
			muscles: [
				"lats",
				"biceps",
				"upperback"
			],
			equip: "bw",
			stab: 1,
			main: true,
			bw: 1,
			inc: 2.5,
			note: "Pars bras tendus, monte le menton au-dessus de la barre. Moins de 5 répétitions ? Utilise un élastique ou fais des descentes lentes. Ajoute du lest pour progresser."
		},
		{
			name: "Tirage vertical prise neutre",
			muscles: [
				"lats",
				"biceps",
				"upperback"
			],
			equip: "gym",
			stab: 3,
			inc: 2.5,
			note: "Poignée en V, buste légèrement incliné. Laisse les bras se tendre en haut, puis tire vers le haut de la poitrine."
		},
		{
			name: "Tractions supination",
			muscles: [
				"lats",
				"biceps",
				"upperback"
			],
			equip: "bw",
			stab: 1,
			bw: 1,
			inc: 2.5,
			note: "Paumes vers toi. Pars bras tendus, monte le menton au-dessus de la barre."
		}
	],
	chest_iso: [
		{
			name: "Écarté à la poulie",
			muscles: ["chest"],
			equip: "gym",
			trend: true,
			inc: 2.5,
			note: "Bras légèrement fléchis, figés. Ouvre jusqu'à l'étirement des pectoraux, puis ramène les mains devant toi.",
			refs: ["wolf2023"]
		},
		{
			name: "Pec deck",
			muscles: ["chest"],
			equip: "gym",
			inc: 2.5,
			note: "Siège réglé pour avoir les poignées à hauteur de poitrine. Ouvre jusqu'à l'étirement, puis ramène."
		},
		{
			name: "Écarté haltères",
			muscles: ["chest"],
			equip: "db",
			inc: 2,
			note: "Allongé sur un banc, bras légèrement fléchis. Ouvre jusqu'à l'étirement des pectoraux, puis ramène."
		}
	],
	side_delt: [
		{
			name: "Élévations latérales poulie",
			muscles: ["sidedelts"],
			equip: "gym",
			trend: true,
			inc: 1,
			hiRep: true,
			note: "Poulie basse, câble qui passe derrière toi. Monte le bras sur le côté jusqu'à l'horizontale.",
			refs: ["wolf2023"]
		},
		{
			name: "Élévations latérales machine",
			muscles: ["sidedelts"],
			equip: "gym",
			inc: 2.5,
			hiRep: true,
			note: "Coudes contre les coussins. Monte jusqu'à l'horizontale, retour contrôlé."
		},
		{
			name: "Élévations latérales haltères",
			muscles: ["sidedelts"],
			equip: "db",
			inc: 1,
			hiRep: true,
			note: "Coudes légèrement fléchis. Monte les bras sur les côtés jusqu'à l'horizontale, sans élan."
		},
		{
			name: "Élévations en Y (Y-raise)",
			muscles: ["sidedelts"],
			equip: "db",
			inc: 1,
			hiRep: true,
			note: "À plat ventre sur un banc incliné. Monte les bras en Y, pouces vers le haut."
		},
		{
			name: "Pompes piquées pieds surélevés",
			muscles: [
				"sidedelts",
				"frontdelts",
				"triceps"
			],
			equip: "bw",
			type: "compound",
			stab: 2,
			bw: .7,
			inc: 0,
			note: "Pieds sur un banc, hanches au-dessus des épaules. Descends la tête vers le sol entre les mains, puis pousse."
		}
	],
	rear_delt: [
		{
			name: "Oiseau à la machine",
			muscles: ["reardelts", "upperback"],
			equip: "gym",
			inc: 2.5,
			hiRep: true,
			note: "Face à la machine (pec deck réglé en arrière), bras presque tendus. Écarte vers l'arrière."
		},
		{
			name: "Oiseau à la poulie",
			muscles: ["reardelts", "upperback"],
			equip: "gym",
			inc: 1,
			hiRep: true,
			note: "Câbles croisés devant toi, bras presque tendus. Écarte vers l'arrière."
		},
		{
			name: "Face pull",
			muscles: ["reardelts", "upperback"],
			equip: "gym",
			inc: 2.5,
			hiRep: true,
			note: "Corde à hauteur de visage. Tire vers le front en écartant les mains, coudes hauts."
		},
		{
			name: "Oiseau haltères",
			muscles: ["reardelts", "upperback"],
			equip: "db",
			inc: 1,
			hiRep: true,
			note: "À plat ventre sur un banc incliné, bras presque tendus. Écarte vers l'arrière."
		},
		{
			name: "Face pull au poids du corps",
			muscles: ["reardelts", "upperback"],
			equip: "bw",
			bw: .5,
			inc: 0,
			hiRep: true,
			note: "Sous une barre haute, corps gainé et incliné. Tire la barre vers le front en écartant les coudes."
		}
	],
	biceps: [
		{
			name: "Curl Bayesian à la poulie",
			muscles: ["biceps"],
			equip: "gym",
			trend: true,
			inc: 1,
			note: "Dos à la poulie, un pas en avant, bras qui part derrière le corps. Plie le coude sans le bouger.",
			refs: ["wolf2023"]
		},
		{
			name: "Curl incliné haltères",
			muscles: ["biceps"],
			equip: "db",
			trend: true,
			inc: 1,
			note: "Assis sur un banc incliné à ~45°, bras pendants derrière le corps. Plie les coudes sans les avancer.",
			refs: ["wolf2023"]
		},
		{
			name: "Curl pupitre",
			muscles: ["biceps"],
			equip: "gym",
			inc: 2.5,
			note: "Bras posés sur le pupitre. Descends jusqu'au bras presque tendu, en contrôlant."
		},
		{
			name: "Curl barre EZ",
			muscles: ["biceps"],
			equip: "gym",
			inc: 2.5,
			note: "Coudes fixes le long du corps. Monte sans élan, descente contrôlée."
		},
		{
			name: "Curl marteau",
			muscles: ["biceps"],
			equip: "db",
			inc: 1,
			note: "Paumes face à face, coudes fixes. Monte sans élan."
		},
		{
			name: "Curl au poids du corps",
			muscles: ["biceps"],
			equip: "bw",
			bw: .5,
			inc: 0,
			note: "Sous une barre, paumes vers le haut, corps gainé. Plie les coudes pour amener le front vers la barre, coudes fixes."
		},
		{
			name: "Tractions supination prise serrée",
			muscles: ["biceps", "lats"],
			equip: "bw",
			type: "compound",
			stab: 1,
			bw: 1,
			inc: 2.5,
			note: "Paumes vers toi, mains à largeur d'épaules. Pars bras tendus, monte le menton au-dessus de la barre."
		},
		{
			name: "Rowing inversé supination",
			muscles: [
				"biceps",
				"lats",
				"upperback"
			],
			equip: "bw",
			type: "compound",
			stab: 2,
			bw: .6,
			inc: 0,
			note: "Sous une barre, paumes vers toi, coudes serrés. Tire la poitrine vers la barre."
		}
	],
	triceps: [
		{
			name: "Extension triceps poulie au-dessus de la tête",
			muscles: ["triceps"],
			equip: "gym",
			trend: true,
			inc: 2.5,
			note: "Dos à la poulie, corde derrière la tête, coudes vers l'avant. Tends les bras au-dessus de la tête.",
			refs: ["maeo2023"]
		},
		{
			name: "Extension triceps au-dessus de la tête",
			muscles: ["triceps"],
			equip: "db",
			trend: true,
			inc: 1,
			note: "Assis, un haltère tenu à deux mains derrière la tête. Tends les bras vers le haut, coudes serrés.",
			refs: ["maeo2023"]
		},
		{
			name: "Extension triceps à la corde",
			muscles: ["triceps"],
			equip: "gym",
			inc: 2.5,
			note: "Coudes collés au corps. Pousse la corde vers le bas en écartant les mains."
		},
		{
			name: "Barre au front",
			muscles: ["triceps"],
			equip: "gym",
			inc: 2.5,
			note: "Allongé sur un banc. Descends la barre derrière le front, coudes fixes, puis tends les bras."
		},
		{
			name: "Pompes diamant",
			muscles: ["triceps", "chest"],
			equip: "bw",
			bw: .65,
			inc: 0,
			note: "Mains rapprochées sous la poitrine, coudes le long du corps. Descends la poitrine vers les mains."
		}
	]
};
const COMPOUND_SLOTS = /* @__PURE__ */ new Set([
	"squat",
	"hinge",
	"hpush",
	"vpush",
	"hpull",
	"vpull"
]);
function equipOk(exEquip, userEquip) {
	if (userEquip === "gym") return true;
	if (userEquip === "db") return exEquip !== "gym";
	return exEquip === "bw";
}
const stabOf = (e, slot) => e.stab ?? (e.type === "compound" || slot && COMPOUND_SLOTS.has(slot) ? 2 : 3);
function scheme(goal, isMain, type, hiRep, stab) {
	if (hiRep) return {
		repMin: 12,
		repMax: 20,
		rest: 75
	};
	if (type === "isolation") {
		if (goal === "strength") return {
			repMin: 8,
			repMax: 12,
			rest: 90
		};
		if (goal === "general") return {
			repMin: 12,
			repMax: 15,
			rest: 75,
			rir: 3
		};
		return {
			repMin: 10,
			repMax: 15,
			rest: 90
		};
	}
	if (goal === "strength") return isMain ? {
		repMin: 3,
		repMax: 5,
		rest: 210
	} : {
		repMin: 5,
		repMax: 8,
		rest: 180
	};
	if (goal === "powerbuilding") return isMain ? {
		repMin: 4,
		repMax: 6,
		rest: 180
	} : {
		repMin: 6,
		repMax: 10,
		rest: 150
	};
	if (goal === "general") return {
		repMin: 8,
		repMax: 12,
		rest: 120,
		rir: 3
	};
	return stab === 3 ? {
		repMin: 8,
		repMax: 12,
		rest: 150
	} : {
		repMin: 6,
		repMax: 10,
		rest: 150
	};
}
/** Alternatives à un exercice : même mouvement d'abord, puis autres exercices du même muscle principal. */
function alternativesFor(ex, p, dayExercises = []) {
	const taken = new Set(dayExercises.map((e) => e.name));
	const prim = ex.muscles && ex.muscles[0];
	const out = [];
	const seen = /* @__PURE__ */ new Set();
	const add = (def, slot, sameMove) => {
		if (seen.has(def.name) || taken.has(def.name) || !equipOk(def.equip, p.equipment)) return;
		seen.add(def.name);
		out.push({
			def,
			slot,
			sameMove
		});
	};
	const own = ex.slot;
	if (own && EXDB[own]) EXDB[own].forEach((d) => add(d, own, true));
	for (const [slot, list] of Object.entries(EXDB)) list.forEach((d) => {
		if (d.muscles[0] === prim) add(d, slot, slot === ex.slot);
	});
	return out;
}
/** Remplace un exercice généré par un autre (de la base ou saisi librement), en gardant séries et superset. */
function swapExercise(ex, p, def, slot) {
	const custom = !def;
	const name = custom ? slot : def.name;
	const inf = custom ? inferExercise(name) : null;
	const type = custom ? inf?.type || ex.type : def.type || (COMPOUND_SLOTS.has(slot) ? "compound" : "isolation");
	const hiRep = !custom && !!def.hiRep;
	const wasHi = ex.repMin >= 12;
	const keepScheme = type === ex.type && hiRep === wasHi;
	const sc = keepScheme ? {
		repMin: ex.repMin,
		repMax: ex.repMax,
		rest: ex.rest,
		rir: ex.rir
	} : scheme(p.goal, false, type, hiRep, def ? stabOf(def, slot) : void 0);
	const bwf = custom ? inferBodyweight(name) : def.bw || 0;
	return {
		...ex,
		id: uid(),
		name,
		type,
		repMin: sc.repMin,
		repMax: sc.repMax,
		rest: ex.superset || keepScheme ? ex.rest ?? sc.rest : sc.rest,
		rir: sc.rir ?? null,
		muscles: custom ? inf?.muscles?.length ? inf.muscles : ex.muscles : [...def.muscles],
		increment: custom ? bwf ? 2.5 : type === "compound" ? 2.5 : 1 : def.inc,
		note: custom ? "" : def.note || "",
		bw: bwf > 0,
		bwFactor: bwf || 1,
		slot: custom ? ex.slot : slot,
		autoMuscles: custom
	};
}
// src/engine/cycle.ts
const PHASES = {
	vol: {
		label: "Volume",
		reps: [[8, 12], [12, 20]],
		rir: {
			from: [3, 2],
			to: [1, 0]
		},
		desc: "Charges modérées, séries plus longues : la phase qui construit le plus de muscle. L'effort monte chaque semaine."
	},
	force: {
		label: "Force",
		reps: [[4, 6], [8, 12]],
		rir: {
			from: [2, 2],
			to: [1, 1]
		},
		desc: "Moins de reps, charges lourdes sur les polyarticulaires : on transforme le muscle construit en force."
	},
	peak: {
		label: "Pic de force",
		reps: [[2, 4], [8, 12]],
		rir: {
			from: [2, 2],
			to: [1, 1]
		},
		isoSets: -1,
		desc: "Charges très lourdes et un peu moins d'isolation pour exprimer ta force maximale en arrivant frais."
	},
	deload: {
		label: "Décharge",
		reps: null,
		rir: null,
		desc: "Semaine allégée (moitié des séries, −10 %) pour évacuer la fatigue du cycle. Le suivant repart avec des charges recalculées."
	},
	heavy: {
		label: "Lourd",
		reps: [[4, 6], [6, 10]],
		rir: {
			from: [2, 2],
			to: [2, 2]
		},
		desc: "Peu de reps, charge lourde."
	},
	medium: {
		label: "Moyen",
		reps: null,
		rir: null,
		desc: "La fourchette de ton programme."
	},
	light: {
		label: "Léger",
		reps: [[12, 15], [15, 20]],
		rir: {
			from: [2, 1],
			to: [2, 1]
		},
		desc: "Beaucoup de reps, charge légère."
	}
};
/** Ordre de rotation des intensités en ondulatoire (par exercice). */
const DUP_ORDER = [
	"heavy",
	"medium",
	"light"
];
/** Ajustement du RIR semaine après semaine en ondulatoire (l'effort monte), puis décharge. */
const DUP_WEEK_RIR = [
	1,
	0,
	0,
	-1
];
function expand(parts) {
	return parts.flatMap(([phase, len]) => Array.from({ length: len }, (_, i) => ({
		phase,
		i,
		len
	})));
}
/** Semaines d'un cycle selon le mode et l'objectif. */
function cycleWeeks(mode, goal) {
	if (mode === "dup") return expand([["dup", 4], ["deload", 1]]);
	return goal === "strength" ? expand([
		["vol", 3],
		["force", 3],
		["peak", 2],
		["deload", 1]
	]) : expand([
		["vol", 4],
		["force", 3],
		["deload", 1]
	]);
}
const WEEK$1 = 6048e5;
/** Position dans le cycle à la date `now` ; les cycles s'enchaînent automatiquement. */
function cyclePosition(c, goal, now, startOfWeek) {
	const weeks = cycleWeeks(c.mode, goal);
	const total = weeks.length;
	const idx = Math.max(0, Math.round((startOfWeek(now) - c.start) / WEEK$1));
	const week = idx % total;
	const cycleStart = c.start + (idx - week) * WEEK$1;
	const def = weeks[week];
	return {
		week,
		total,
		n: Math.floor(idx / total) + 1,
		def,
		weeks,
		cycleStart,
		phaseStart: cycleStart + (week - def.i) * WEEK$1
	};
}
const lerp = (a, b, t) => Math.round(a + (b - a) * t);
/**
* Paramètres d'un exercice pour la semaine courante.
* @param dupIndex  en ondulatoire : nombre de fois où l'exercice a déjà été fait dans ce cycle
* @param baseRir   RIR habituel de l'exercice (sert en ondulatoire)
*/
function exercisePlan(pos, ex, baseRir, dupIndex = 0) {
	const iso = ex.type === "isolation" ? 1 : 0;
	const { def } = pos;
	const key = def.phase === "dup" ? DUP_ORDER[dupIndex % DUP_ORDER.length] : def.phase;
	const P = PHASES[key];
	const base = {
		key,
		label: P.label,
		repMin: ex.repMin,
		repMax: ex.repMax,
		rir: null,
		sets: ex.sets,
		deload: key === "deload"
	};
	if (key === "deload") return base;
	if (P.reps) [base.repMin, base.repMax] = P.reps[iso];
	const t = def.len > 1 ? def.i / (def.len - 1) : 1;
	let rir = P.rir ? lerp(P.rir.from[iso], P.rir.to[iso], t) : baseRir;
	if (def.phase === "dup") rir += DUP_WEEK_RIR[def.i] ?? 0;
	base.rir = Math.max(iso ? 0 : 1, rir);
	if (iso && P.isoSets) base.sets = Math.max(2, ex.sets + P.isoSets);
	return base;
}
/** Part du 1RM correspondant à `reps` reps à `rir` reps de l'échec (Epley inversé). */
const pctOf1RM = (reps, rir, k = 35) => 1 / (1 + (reps + rir) / k);
/** Fourchette d'intensité « ≈ 75–80 % » pour une fourchette de reps et un RIR. */
function intensityLabel(repMin, repMax, rir) {
	const hi = Math.round(pctOf1RM(repMin, rir) * 100);
	const lo = Math.round(pctOf1RM(repMax, rir) * 100);
	return lo === hi ? `≈ ${hi} %` : `≈ ${lo}–${hi} %`;
}
// src/state/format.ts
const DAY = 864e5;
const WEEK = 7 * DAY;
const fmt = (n) => (Math.round(n * 100) / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
const norm = (s) => String(s || "").trim().toLowerCase();
function startOfWeek(ts) {
	const d = new Date(ts);
	d.setHours(0, 0, 0, 0);
	const wd = (d.getDay() + 6) % 7;
	return d.getTime() - wd * DAY;
}
// src/engine/coach.ts
const science = (c) => c.settings.engine !== "classic";
function findEx(c, exId) {
	for (const d of c.program.days) for (const e of d.exercises) if (e.id === exId) return e;
	return null;
}
function findExByName(c, name) {
	for (const d of c.program.days) for (const e of d.exercises) if (norm(e.name) === norm(name)) return e;
	return null;
}
/**
* Entrées passées d'un exercice (plus récente d'abord).
* Le même exercice (même nom) avec la même fourchette de reps dans une autre séance du programme
* compte comme le même mouvement : une seule progression, quelle que soit la séance.
* Si l'exercice n'a jamais été fait (nouveau programme), on reprend l'historique d'un exercice
* du même nom : la progression continue.
*/
function exHistory(c, ref, { includeDeload = true } = {}) {
	const id = typeof ref === "string" ? ref : ref.id;
	const ex = typeof ref === "string" ? findEx(c, ref) : ref;
	const collect = (match) => {
		const out = [];
		for (let i = c.sessions.length - 1; i >= 0; i--) {
			const s = c.sessions[i];
			if (!includeDeload && s.deload) continue;
			const e = s.entries.find(match);
			if (e && e.sets.length) out.push({
				session: s,
				entry: e
			});
		}
		return out;
	};
	const same = (x) => {
		if (x.exId === id) return true;
		if (!ex || norm(x.name) !== norm(ex.name)) return false;
		const o = findEx(c, x.exId);
		return !!o && o.repMin === ex.repMin && o.repMax === ex.repMax;
	};
	let out = collect(same);
	if (!out.length && ex && ex.name) out = collect((x) => norm(x.name) === norm(ex.name));
	return out;
}
const topWeight = (entry) => Math.max(...entry.sets.map((s) => s.weight));
const e1rm = (w, r, k = 35) => w > 0 && r > 0 ? w * (1 + r / k) : 0;
/** Part du poids du corps à ajouter à la charge (exercices lestés). */
function bwOffset(c, ex) {
	const bw = c.settings.bodyWeight;
	return ex && ex.bw && bw && bw > 0 ? bw * (ex.bwFactor || 1) : 0;
}
const entryOffset = (c, entry) => bwOffset(c, findEx(c, entry.exId) || findExByName(c, entry.name));
/** Meilleur 1RM estimé d'une séance (Epley, poids du corps compris pour les exercices lestés). */
function entryBest(c, entry) {
	const off = entryOffset(c, entry);
	const k = repsK(findEx(c, entry.exId) || findExByName(c, entry.name) || { name: entry.name });
	return Math.max(0, ...entry.sets.map((s) => e1rm(s.weight + off, s.reps, k)));
}
function bestBefore(c, name) {
	let best = 0;
	for (const s of c.sessions) for (const e of s.entries) if (norm(e.name) === norm(name)) best = Math.max(best, entryBest(c, e));
	return best;
}
function roundTo(x, step) {
	const st = step > 0 ? step : 2.5;
	return Math.round(x / st) * st;
}
const restFallback = (c) => science(c) ? void 0 : c.settings.rest;
function restFor(c, ex) {
	if (!ex) return c.settings.rest;
	return restAfter(ex, restFallback(c));
}
/** Identifiant de groupe pour chaque exercice (les exercices liés au suivant partagent le même). */
function groupIds(exs) {
	let g = 0;
	return exs.map((ex, i) => {
		const id = g;
		if (!(ex.superset && i < exs.length - 1)) g++;
		return id;
	});
}
/** Mode classique : double progression avec incrément fixe et deload après N échecs. */
function classicTarget(c, ex, h) {
	const n = Math.max(1, ex.sets | 0);
	const fill = (r) => Array(n).fill(r);
	const refs = ["helms2016"];
	if (!h.length) return {
		weight: ex.startWeight || 0,
		reps: fill(ex.repMin),
		kind: "start",
		refs,
		msg: `Première fois : vise ${ex.repMin}–${ex.repMax} reps propres et ajuste la charge.`,
		why: "Sans historique, on part de la charge de départ du programme."
	};
	const last = h[0].entry;
	const planned0 = setsPlanned(ex, h[0].session.date);
	const { w, sets: top } = workSets(last);
	const work = top.slice(0, planned0);
	const did = (i) => work[i]?.reps ?? work[work.length - 1]?.reps ?? ex.repMin;
	const failedAt = (entry, date) => {
		const planned = setsPlanned(ex, date);
		const ws = workSets(entry).sets.slice(0, planned);
		return ws.length < planned || ws.some((s) => s.reps < ex.repMin);
	};
	const why = `Double progression : +1 rep par série jusqu'à ${ex.repMax}, puis +${fmt(ex.increment)} kg et retour à ${ex.repMin} reps.`;
	if (work.length >= planned0 && work.every((s) => s.reps >= ex.repMax)) {
		if (!(ex.increment > 0)) return {
			weight: w,
			reps: fill(ex.repMax),
			kind: "max",
			why,
			refs,
			msg: "Haut de fourchette atteint Ajoute du lest ou monte la fourchette de reps."
		};
		return {
			weight: w + ex.increment,
			reps: fill(ex.repMin),
			kind: "up",
			why,
			refs,
			msg: `${ex.repMax} reps sur toutes les séries → +${fmt(ex.increment)} kg`
		};
	}
	if (failedAt(last, h[0].session.date)) {
		let fails = 0;
		for (const { entry, session } of h) {
			if (topWeight(entry) !== w || !failedAt(entry, session.date)) break;
			fails++;
		}
		const after = c.settings.deloadAfter;
		if (after > 0 && fails >= after && w > 0) {
			const pct = c.settings.deloadPct;
			return {
				weight: Math.max(0, roundTo(w * (1 - pct / 100), ex.increment)),
				reps: fill(ex.repMin),
				kind: "deload",
				why,
				refs,
				msg: `${fails} séances sous ${ex.repMin} reps → deload −${pct} %, on repart plus fort.`
			};
		}
		return {
			weight: w,
			why,
			refs,
			reps: Array.from({ length: n }, (_, i) => Math.min(ex.repMax, Math.max(ex.repMin, did(i)))),
			kind: "retry",
			msg: `Pas encore ${ex.repMin} reps partout → même charge, on retente.`
		};
	}
	return {
		weight: w,
		why,
		refs,
		reps: Array.from({ length: n }, (_, i) => Math.min(ex.repMax, did(i) + 1)),
		kind: "reps",
		msg: "Même charge, +1 rep par série."
	};
}
/** Position dans le cycle en cours (null : pas de périodisation, ou mode classique). */
function cyclePos(c, now = c.now) {
	const cy = c.settings.cycle;
	if (!cy || !science(c)) return null;
	return cyclePosition(cy, c.settings.goal, now, startOfWeek);
}
const cycleDeloadWeek = (c) => cyclePos(c)?.def.phase === "deload";
/** Paramètres de la semaine pour un exercice (null sans cycle). */
function planFor(c, ex) {
	const pos = cyclePos(c);
	if (!pos) return null;
	const k = pos.def.phase === "dup" ? exHistory(c, ex, { includeDeload: false }).filter((h) => h.session.date >= pos.cycleStart && h.entry.ph && DUP_ORDER.includes(h.entry.ph)).length : 0;
	return exercisePlan(pos, {
		type: exerciseType(ex),
		repMin: ex.repMin,
		repMax: ex.repMax,
		sets: ex.sets
	}, targetRir(ex, c.settings), k);
}
/** Cible de la prochaine séance d'un exercice. */
function computeTarget(c, ex0, plan = planFor(c, ex0)) {
	const cyc = plan && !plan.deload ? plan : null;
	const ex = cyc ? {
		...ex0,
		repMin: cyc.repMin,
		repMax: cyc.repMax,
		rir: cyc.rir ?? ex0.rir,
		sets: cyc.sets,
		rangeChangedAt: void 0
	} : ex0;
	const all = exHistory(c, ex0, { includeDeload: false });
	let h = all;
	if (cyc) {
		const pos = cyclePos(c);
		const since = pos.def.phase === "dup" ? c.now - 6 * WEEK : pos.phaseStart;
		h = all.filter((x) => x.entry.ph === cyc.key && x.session.date >= since);
	}
	const off = bwOffset(c, ex);
	let t = science(c) ? scienceTarget(ex, h, c.settings, off, rirBias(c)) : classicTarget(c, ex, h);
	if (cyc && !h.length && all.length) t = phaseStart(c, ex, all, cyc, off);
	if (t.kind === "start" && ex.autoFrom) t = {
		...t,
		msg: `Nouvelle variante (remplace ${ex.autoFrom}) : charge de départ estimée prudemment, ajuste si besoin.`,
		why: `L'app a remplacé ${ex.autoFrom} après un plateau. La charge de départ correspond à ~80 % de ton niveau sur l'ancien exercice ; le RIR que tu noteras la recalibrera dès la séance suivante.`
	};
	if (science(c) && h.length >= 4) {
		const tr = exerciseTrend(adjust(h, off, rirBias(c)), targetRir(ex, c.settings));
		if (tr && tr.plateauWeeks) t = {
			...t,
			plateau: tr.plateauWeeks,
			why: `${t.why} Pas de record depuis ${tr.plateauWeeks} semaines : si ça continue, change de variante ou de fourchette de reps pour relancer la progression.`
		};
	}
	if (!cyc && science(c)) t = otherSessions(c, ex, all, t, off);
	const sw = ex0.setWeight;
	if (sw && isNum(sw.w) && sw.at > (all[0]?.session.date || 0)) t = {
		...t,
		weight: sw.w,
		kind: "manual",
		msg: `Charge réglée à la main : ${fmt(sw.w)} kg${off ? " de lest" : ""}.`,
		why: "Tu as choisi cette charge dans le programme. L'app reprend la main dès la séance suivante, d'après les reps et le RIR que tu noteras."
	};
	else if (all.length && t.weight + off > 0 && t.kind !== "start") {
		const gapDays = (c.now - all[0].session.date) / DAY;
		const f = gapDays >= 56 ? .85 : gapDays >= 28 ? .92 : 1;
		if (f < 1) {
			const w = Math.max(0, roundTo((t.weight + off) * f - off, ex.increment || 2.5));
			const weeks = Math.floor(gapDays / 7);
			t = {
				...t,
				weight: w,
				reps: Array(t.reps.length).fill(ex.repMin),
				kind: "down",
				msg: `Reprise après ${weeks} semaine${weeks > 1 ? "s" : ""} sans cet exercice : −${Math.round((1 - f) * 100)} % pour repartir en douceur.`,
				why: "Jusqu'à environ 4 semaines d'arrêt, la force maximale se maintient ; au-delà, elle baisse progressivement. On reprend un peu plus léger, et le RIR que tu noteras recalibre la charge dès la séance suivante : après une pause, on retrouve son niveau en quelques semaines.",
				refs: ["bosquet2013", "halonen2024"]
			};
		}
	}
	const dl = c.settings.deload;
	if (dl && dl.left > 0 || plan?.deload) {
		const n = Math.max(1, Math.ceil(t.reps.length / 2));
		const w = t.weight;
		const rir = (isNum(t.rir) ? t.rir : 2) + 2;
		t = {
			...t,
			weight: w,
			reps: t.reps.slice(0, n),
			rir,
			kind: "deload",
			msg: `${plan?.deload && !(dl && dl.left > 0) ? "Semaine de décharge du cycle" : "Décharge"} : ${n} série${n > 1 ? "s" : ""}, même charge, garde ~${rir} reps en réserve.`,
			why: "Diviser les séries par deux et s'arrêter plus loin de l'échec dissipe la fatigue accumulée. On garde la charge : réduire le volume en conservant l'intensité suffit à garder ses acquis, alors qu'arrêter complètement fait perdre un peu de force. La progression reprend ensuite là où elle s'était arrêtée ; les séances de décharge ne sont pas prises en compte dans les calculs.",
			refs: [
				"bell2023",
				"bickel2011",
				"coleman2024"
			]
		};
	}
	return t;
}
/**
* Le même exercice, fait entre-temps dans une autre séance avec une autre fourchette de reps :
* la charge suit l'évolution de la force estimée sur toutes les séances (en pourcentage), en
* partant de la dernière perf faite ici. Le pourcentage plutôt qu'une conversion directe :
* on est plus fort dans la fourchette qu'on travaille, une perf à 6 reps prédit mal une charge pour 12.
*/
function otherSessions(c, ex, own, t, off) {
	if (!own.length || [
		"start",
		"deload",
		"manual",
		"phase",
		"reset"
	].includes(t.kind) || !(ex.increment > 0)) return t;
	const ownLast = own[0].session.date;
	const named = [];
	for (let i = c.sessions.length - 1; i >= 0; i--) {
		const s = c.sessions[i];
		if (s.deload) continue;
		const e = s.entries.find((x) => norm(x.name) === norm(ex.name) && x.sets.length);
		if (e) named.push({
			session: s,
			entry: e
		});
	}
	const mine = new Set(own.map((x) => x.session));
	const others = named.filter((x) => !mine.has(x.session));
	const since = others.filter((x) => x.session.date > ownLast);
	const base = others.filter((x) => x.session.date <= ownLast);
	if (!since.length || !base.length) return t;
	const q = targetRir(ex, c.settings);
	const K = repsK(ex);
	const then = smoothedE1(adjust(base, off, rirBias(c)), q, K);
	const now = smoothedE1(adjust(others, off, rirBias(c)), q, K);
	if (!(then > 0) || !(now > 0)) return t;
	const ratio = Math.min(1.075, Math.max(.925, now / then));
	if (Math.abs(ratio - 1) < .02) return t;
	const lastW = topWeight(own[0].entry);
	let nw = Math.max(0, roundTo((t.weight + off) * ratio - off, ex.increment));
	nw = Math.min(nw, Math.max(t.weight, roundTo((lastW + off) * 1.125 - off, ex.increment)));
	if (nw === t.weight) return t;
	const pct = Math.round((ratio - 1) * 100);
	const where = since[0].session.dayName ? ` (${since[0].session.dayName})` : "";
	const ownReps = own[0].entry.sets.filter((s) => s.weight === lastW).map((s) => s.reps);
	const reps = nw > t.weight ? t.reps.map((r, i) => Math.min(r, Math.max(ex.repMin, Math.min(ex.repMax, ownReps[i] ?? ex.repMin)))) : t.reps;
	return {
		...t,
		weight: nw,
		reps,
		kind: nw > t.weight ? "up" : "down",
		msg: `Force ${pct > 0 ? "en hausse" : "en baisse"} sur cet exercice dans une autre séance${where} : ${pct > 0 ? "+" : ""}${pct} % → ${fmt(nw)} kg${off ? " de lest" : ""}.`,
		why: `Tu as fait ${ex.name} dans une autre séance depuis la dernière fois ici, avec une autre fourchette de reps. Ta force estimée (1RM) y a évolué de ${pct > 0 ? "+" : ""}${pct} % : la charge d'ici suit dans la même proportion, en partant de ta dernière perf dans cette fourchette (on est plus fort dans la fourchette qu'on travaille : un pourcentage est plus juste qu'une conversion directe). Ajustement plafonné à ±7,5 %.`,
		refs: [...t.refs, "epley1985"]
	};
}
/** Début de phase : charge recalculée depuis le 1RM estimé pour la nouvelle fourchette et le nouveau RIR. */
function phaseStart(c, ex, all, plan, off) {
	const q = targetRir(ex, c.settings);
	const n = Math.max(1, ex.sets | 0);
	const lastW = Math.max(0, ...all[0].entry.sets.map((x) => x.weight));
	const base = {
		rir: q,
		reps: Array(n).fill(ex.repMin),
		kind: "phase",
		refs: [
			"zourdos2016",
			"helms2018",
			"moesgaard2022"
		]
	};
	const K = repsK(ex);
	const e1 = smoothedE1(adjust(all, off, rirBias(c)), q, K);
	if (!(ex.increment > 0) || !(e1 > 0) || !(lastW + off > 0)) return {
		...base,
		weight: lastW,
		msg: `${plan.label} : ${ex.repMin}–${ex.repMax} reps, garde ~${q} rep${q > 1 ? "s" : ""} en réserve.`,
		why: `Nouvelle phase du cycle : on change de fourchette de reps. Ajuste la difficulté pour finir à ~${q} reps de l'échec ; le RIR que tu noteras guidera la suite.`
	};
	const w = Math.max(0, roundTo(sci.loadFor(e1, ex.repMin, q, K) - off, ex.increment));
	const pct = intensityLabel(ex.repMin, ex.repMin, q);
	return {
		...base,
		weight: w,
		msg: `${plan.label} : ${ex.repMin}–${ex.repMax} reps à ~${q} RIR → ${fmt(w)} kg${off ? " de lest" : ""} (${pct} de ton 1RM).`,
		why: `Nouvelle phase du cycle. La charge est calculée depuis ton 1RM estimé (${loadLabel(e1, off, 0)}) pour ${ex.repMin} reps à ~${q} reps de l'échec, soit ${pct} du 1RM. Ce n'est pas un pourcentage figé : le RIR que tu notes ajuste la charge dès les séries suivantes, ce qui suit ta forme du jour mieux qu'un % fixe.`
	};
}
/**
* Charge ou 1RM à afficher. Les calculs comptent le poids du corps des exercices lestés,
* mais on affiche le lest : « PDC + 50 kg » plutôt que 131 kg.
*/
function loadLabel(total, off, digits = 1) {
	const r = (x) => fmt(Math.round(x * 10 ** digits) / 10 ** digits);
	if (!(off > 0)) return `${r(total)} kg`;
	const add = total - off;
	if (Math.abs(add) < .5) return "PDC";
	return add > 0 ? `PDC + ${r(add)} kg` : `PDC − ${r(-add)} kg`;
}
function calibrationSamples(c) {
	const from = c.settings.rirBiasResetAt || 0;
	const out = [];
	for (let i = c.sessions.length - 1; i >= 0 && out.length < 12; i--) {
		const s = c.sessions[i];
		if (s.date < from) break;
		for (const e of s.entries) for (const set of e.sets) if (set.fail && isNum(set.est) && isNum(set.at)) out.push({
			...set,
			t: s.date,
			name: e.name
		});
	}
	return out;
}
/** Biais de RIR personnel (calibration), appliqué aux RIR notés dans tous les calculs. 0 en mode classique. */
function rirBias(c) {
	c.rirBias ??= science(c) ? rirBiasInfo(c).bias : 0;
	return c.rirBias;
}
function rirBiasInfo(c) {
	const samples = calibrationSamples(c);
	return {
		...computeRirBias(samples),
		last: samples[0]?.t || 0
	};
}
function coachLog(c, entry) {
	const log = c.settings.coachLog || [];
	c.settings.coachLog = [{
		id: uid(),
		t: c.now,
		seen: false,
		...entry
	}, ...log].slice(0, 30);
}
/** Nouvelle fourchette de reps pour relancer un exercice qui stagne. */
function rangeForPlateau(c, ex) {
	const [a, b] = [ex.repMin, ex.repMax];
	let r;
	if (c.settings.goal === "strength" && exerciseType(ex) === "compound") r = b <= 5 ? [5, 8] : [3, 5];
	else if (b <= 10) r = [a + 4, b + 5];
	else r = [Math.max(5, a - 4), Math.max(8, b - 5)];
	ex.baseRange = ex.baseRange || [a, b];
	ex.repMin = r[0];
	ex.repMax = r[1];
	ex.rangeChangedAt = c.now;
	return {
		kind: "range",
		text: `${ex.name} : fourchette ${a}–${b} → ${r[0]}–${r[1]} reps.`,
		why: "Pas de record depuis plus de 3 semaines. Changer de fourchette apporte un stimulus nouveau ; la charge est recalculée depuis ton 1RM estimé, tu ne repars pas de zéro.",
		refs: ["schoenfeld2017load", "kassiano2022"]
	};
}
/** Remplace un exercice qui stagne par une variante du même mouvement (charge estimée prudemment). */
function swapForPlateau(c, day, i, h, off, q) {
	const ex = day.exercises[i];
	const alts = alternativesFor(ex, { equipment: c.program.meta?.equipment || "gym" }, day.exercises);
	const alt = alts.find((x) => x.sameMove) || alts[0];
	if (!alt) return null;
	const nx = swapExercise(ex, { goal: c.settings.goal }, alt.def, alt.slot);
	if (ex.baseRange && exerciseType(nx) === exerciseType(ex)) {
		nx.repMin = ex.baseRange[0];
		nx.repMax = ex.baseRange[1];
	}
	delete nx.baseRange;
	delete nx.rangeChangedAt;
	const e1 = smoothedE1(adjust(h, off, rirBias(c)), q, repsK(ex)) * .8;
	nx.startWeight = Math.max(0, roundTo(sci.loadFor(e1, nx.repMin, q, repsK(nx)) - bwOffset(c, nx), nx.increment || 2.5));
	nx.autoFrom = ex.name;
	day.exercises[i] = nx;
	return {
		kind: "swap",
		text: `${ex.name} → ${nx.name} (${nx.repMin}–${nx.repMax} reps, départ ~${fmt(nx.startWeight)} kg${nx.bw ? " de lest" : ""}).`,
		why: `Plateau persistant malgré le changement de fourchette : une variante du même mouvement sollicite le muscle autrement. Charge de départ estimée prudemment (80 % de ton 1RM sur ${ex.name}).`,
		refs: ["kassiano2022"]
	};
}
/** Détecte les plateaux et ajuste le programme (mode science). Modifie c.program / c.settings ; renvoie le nombre de changements. */
function autoAdjustPlateaus(c) {
	if (!science(c)) return 0;
	let n = 0;
	for (const d of c.program.days) for (let i = 0; i < d.exercises.length; i++) {
		const ex = d.exercises[i];
		if (!(ex.increment > 0) || !ex.name || c.now - (ex.autoAt || 0) < 24192e5) continue;
		const h = exHistory(c, ex, { includeDeload: false });
		if (h.length < 4 || ex.autoAt && h[0].session.date < ex.autoAt) continue;
		const off = bwOffset(c, ex);
		const q = targetRir(ex, c.settings);
		const tr = exerciseTrend(adjust(h, off, rirBias(c)), q);
		if (!tr || tr.plateauWeeks < 3) continue;
		const prev = JSON.parse(JSON.stringify(ex));
		const stage = ex.autoStage || 0;
		const change = c.settings.cycle ? swapForPlateau(c, d, i, h, off, q) : stage % 2 === 1 && swapForPlateau(c, d, i, h, off, q) || rangeForPlateau(c, ex);
		if (!change) continue;
		const cur = d.exercises[i];
		cur.autoAt = c.now;
		cur.autoStage = stage + 1;
		coachLog(c, {
			...change,
			day: d.name,
			newId: cur.id,
			prev,
			weeks: tr.plateauWeeks
		});
		n++;
	}
	return n;
}
/** Records battus par une séance, comparés aux séances déjà dans c.sessions. */
function sessionPRs(c, entries) {
	const prs = [];
	for (const e of entries) {
		const before = bestBefore(c, e.name);
		const now = entryBest(c, e);
		if (before > 0 && now > before) prs.push({
			name: e.name,
			value: now,
			before
		});
	}
	return prs;
}
/** Effets d'une séance terminée sur les réglages : compteur de décharge. Renvoie true si une décharge vient de finir. */
function applyDeload(c, session) {
	if (!session.deload) return false;
	const dl = c.settings.deload;
	if (dl) {
		dl.left--;
		if (dl.left <= 0) {
			c.settings.deload = null;
			c.settings.lastDeloadAt = c.now;
			return true;
		}
		return false;
	}
	c.settings.lastDeloadAt = c.now;
	return false;
}
/**
* Enregistre une séance terminée (de l'app ou de la montre) :
* records, ajout à l'historique, compteur de décharge, plateaux.
* Modifie c.sessions, c.settings et c.program.
*/
function processSession(c, session) {
	const prs = sessionPRs(c, session.entries);
	session.prs = prs;
	c.sessions.push(session);
	c.rirBias = void 0;
	c.sessions.sort((a, b) => a.date - b.date);
	return {
		prs,
		deloadEnded: applyDeload(c, session),
		coach: autoAdjustPlateaus(c)
	};
}
/** Séance suggérée : celle qui suit la dernière faite. */
function nextDay(c) {
	const days = c.program.days;
	if (!days.length) return null;
	const last = c.sessions[c.sessions.length - 1];
	if (!last) return days[0];
	return days[(days.findIndex((d) => d.id === last.dayId) + 1) % days.length] || days[0];
}
/** Vrai si la prochaine séance est une séance de décharge. */
const deloadNow = (c) => !!(c.settings.deload && c.settings.deload.left > 0) || cycleDeloadWeek(c);
// src/engine/settings.ts
const DEFAULT_SETTINGS = {
	engine: "science",
	goal: "hypertrophy",
	daysPerWeek: 3,
	logRir: true,
	barWeight: 20,
	plates: [
		25,
		20,
		15,
		10,
		5,
		2.5,
		1.25
	],
	rest: 120,
	deloadAfter: 2,
	deloadPct: 10,
	sound: true,
	deload: null,
	cycle: null,
	lastDeloadAt: 0,
	deloadSnooze: 0,
	goals: [],
	bodyWeight: null,
	volumeTarget: "optimal",
	failureMode: "off",
	autoCalib: true,
	rirBiasResetAt: 0,
	coachLog: []
};
// src/engine/watch.ts
const KIND_SHORT = {
	phase: "Phase",
	reset: "↻ Relance",
	start: "Nouveau",
	up: "↑ Charge",
	reps: "+ reps",
	retry: "Consolide",
	down: "↓ Charge",
	deload: "Décharge",
	max: "Top",
	manual: "Réglée"
};
const NAME_MAX = 24;
const cut = (s, n) => s.length > n ? `${s.slice(0, n - 1)}…` : s;
/** Séances de la montre pas encore prises en compte par l'app (décharge, plateaux). */
const unapplied = (c) => c.sessions.filter((s) => s.source === "watch" && !(c.settings.watchApplied || []).includes(s.id));
/** Applique (en mémoire) les séances de la montre que l'app n'a pas encore vues. Modifie c. */
function catchUp(c) {
	const todo = new Set(unapplied(c).map((s) => s.id));
	if (!todo.size) return;
	const all = c.sessions;
	c.sessions = all.filter((s) => !todo.has(s.id));
	for (const s of all.filter((x) => todo.has(x.id)).sort((a, b) => a.date - b.date)) {
		const prs = s.prs;
		processSession(c, s);
		if (prs) s.prs = prs;
		c.settings.watchApplied = [...c.settings.watchApplied || [], s.id].slice(-50);
	}
}
/** Prochaine séance pour la montre. Ne modifie pas c (travaille sur une copie). */
function buildWatchPlan(c0) {
	const c = structuredClone(c0);
	catchUp(c);
	const day = nextDay(c);
	if (!day || !day.exercises.length) return null;
	const gids = groupIds(day.exercises);
	const deload = deloadNow(c);
	return {
		v: 1,
		gen: c.now,
		dayId: day.id,
		dayName: cut(day.name, NAME_MAX),
		deload,
		ex: day.exercises.map((ex, i) => {
			const t = computeTarget(c, ex, planFor(c, ex));
			const inGroup = gids.filter((g) => g === gids[i]).length > 1;
			return {
				id: ex.id,
				n: cut(ex.name, NAME_MAX),
				bw: !!ex.bw,
				inc: ex.increment > 0 ? ex.increment : 2.5,
				rest: restFor(c, ex),
				ss: inGroup ? String.fromCharCode(65 + gids[i]) : null,
				sets: t.reps.map((r) => isNum(t.rir) ? {
					w: t.weight,
					r,
					rir: t.rir
				} : {
					w: t.weight,
					r
				}),
				msg: KIND_SHORT[t.kind]
			};
		})
	};
}
const num = (x, min, max) => isNum(x) && x >= min && x <= max ? x : null;
/** Vérifie une séance envoyée par la montre. Renvoie un message d'erreur, ou null si elle est valide. */
function validateWatchSession(x) {
	const s = x;
	if (!s || typeof s !== "object") return "body";
	if (s.v !== 1) return "version";
	if (typeof s.id !== "string" || !/^w-\d{10,16}$/.test(s.id)) return "id";
	if (num(s.start, 0xe8d4a51000, 0x9184e72a000) === null || num(s.end, 0xe8d4a51000, 0x9184e72a000) === null || s.end < s.start) return "dates";
	if (!Array.isArray(s.entries) || s.entries.length > 40) return "entries";
	for (const e of s.entries) {
		if (!e || typeof e.exId !== "string" || !Array.isArray(e.sets) || e.sets.length > 30) return "entry";
		for (const st of e.sets) {
			if (num(st?.weight, -500, 1e3) === null || num(st?.reps, 0, 200) === null) return "set";
			if (st.rir !== void 0 && num(st.rir, 0, 10) === null) return "rir";
		}
	}
	return null;
}
/**
* Transforme une séance de la montre en séance de l'app (records compris).
* `deload` : la séance prévue était une décharge (calculé côté serveur).
*/
function fromWatch(c0, ws) {
	const c = structuredClone(c0);
	catchUp(c);
	const day = c.program.days.find((d) => d.id === ws.dayId) || null;
	const nameOf = (exId, fallback) => day?.exercises.find((e) => e.id === exId)?.name || c.program.days.flatMap((d) => d.exercises).find((e) => e.id === exId)?.name || fallback || exId;
	const entries = ws.entries.map((e) => ({
		exId: e.exId,
		name: nameOf(e.exId, e.name),
		sets: e.sets.map((s) => isNum(s.rir) ? {
			weight: s.weight,
			reps: s.reps,
			rir: s.rir
		} : {
			weight: s.weight,
			reps: s.reps
		})
	})).filter((e) => e.sets.length);
	const session = {
		id: ws.id,
		dayId: ws.dayId,
		dayName: day?.name || ws.dayName || "",
		date: ws.start,
		end: ws.end,
		notes: "",
		entries,
		source: "watch"
	};
	if (deloadNow(c)) session.deload = true;
	session.prs = sessionPRs(c, entries);
	if (ws.hr && (isNum(ws.hr.avg) || isNum(ws.hr.max))) session.hr = {
		avg: ws.hr.avg,
		max: ws.hr.max
	};
	return session;
}
const sessionToRow = (s, userId) => ({
	user_id: userId,
	id: s.id,
	day_id: s.dayId ?? null,
	day_name: s.dayName || "",
	started_at: new Date(s.date).toISOString(),
	ended_at: s.end ? new Date(s.end).toISOString() : null,
	notes: s.notes || "",
	entries: s.entries || [],
	prs: s.prs || [],
	updated_at: (/* @__PURE__ */ new Date()).toISOString(),
	...s.source === "watch" ? { source: "watch" } : {},
	...s.hr ? { hr: s.hr } : {},
	...s.deload ? { deload: true } : {}
});
const sessionFromRow = (r) => ({
	id: r.id,
	dayId: r.day_id,
	dayName: r.day_name,
	date: Date.parse(r.started_at),
	end: r.ended_at ? Date.parse(r.ended_at) : Date.parse(r.started_at),
	notes: r.notes || "",
	entries: r.entries || [],
	prs: r.prs || [],
	...r.source === "watch" ? { source: "watch" } : {},
	...r.hr ? { hr: r.hr } : {},
	...r.deload ? { deload: true } : {}
});
/** Contexte côté serveur, depuis les lignes `profiles` et `sessions`. */
function serverCtx(profile, rows, now) {
	return {
		program: profile.program,
		settings: {
			...DEFAULT_SETTINGS,
			...profile.settings
		},
		sessions: rows.map(sessionFromRow).sort((a, b) => a.date - b.date),
		now
	};
}
export { KIND_SHORT, buildWatchPlan, catchUp, fromWatch, serverCtx, sessionFromRow, sessionToRow, unapplied, validateWatchSession };
