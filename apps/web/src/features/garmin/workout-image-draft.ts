export type RunStep = {
  meters: number;
  fast: string;
  slow: string;
  zone?: string;
  label?: string;
  phase?: 'Aquecer' | 'Moderado' | 'Recuperar' | 'Desaquecer';
};
export function runStepLabel(step: RunStep) {
  return (
    (step.label || step.phase ? (step.label ?? step.phase) + ' · ' : '') +
    step.meters.toLocaleString('pt-BR') +
    ' m · ' +
    step.fast +
    '–' +
    step.slow +
    ' min/km' +
    (step.zone ? ' · ' + step.zone : '')
  );
}
export type SwimSeries = {
  reps: number;
  meters: number;
  rest: number;
  label?: string;
};
export function workoutImageDraft(text: string, sport: string, source = '') {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const normalize = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const series: SwimSeries[] = [];
  const issues: string[] = [];
  const table =
    sport === 'LAP_SWIMMING' && /volume|\d\s*[x×]\s*\d+\s*m/i.test(text);
  let swimName = '';
  // A workout summary and its pre-activity notes can describe different prescriptions.
  const compactTitle =
    table &&
    lines.find(
      (line) =>
        /^\d/.test(line) && line.includes('+') && /\d\s*[x×]\s*\d/i.test(line),
    );
  const choices: { id: string; title: string; series: SwimSeries[] }[] = [];
  let notice = '';
  let screenDate = '';
  const d = /(\d{1,2})\s+(?:de\s+)?(\p{L}+)\s*,?\s*(?:de\s+)?(\d{4})/u.exec(
    normalize(lines[0] ?? ''),
  );
  const months =
    'janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro'.split(
      ' ',
    );
  if (d && months.includes(d[2]))
    screenDate =
      d[3] +
      '-' +
      String(months.indexOf(d[2]) + 1).padStart(2, '0') +
      '-' +
      d[1].padStart(2, '0');
  if (compactTitle && /dist[aâ]ncia|coment[aá]rios|planejado/i.test(text)) {
    function parseSet(raw: string): SwimSeries | undefined {
      const token = raw.trim().replace(/^[-•–]\s*/, '');
      const match =
        /^(?:(aquecer|esfriar|aquecimento|desaquecimento)\s+)?(?:(\d+)\s*[x×]\s*)?(\d+)\s*m?\s+([a-z]+\d*)(?:\s+\d)?$/i.exec(
          token,
        );
      if (!match) return;
      const reps = Number(match[2] ?? 1),
        meters = Number(match[3]);
      if (reps < 1 || reps > 100 || meters < 1) return;
      return {
        reps,
        meters,
        rest: 0,
        label: [match[1], match[4]].filter(Boolean).join(' · '),
      };
    }
    function candidate(id: string, title: string, parts: string[]) {
      const sets = parts.map(parseSet);
      if (sets.length && sets.every((s): s is SwimSeries => Boolean(s)))
        choices.push({ id, title, series: sets });
    }
    swimName = compactTitle.replace(/\s+\d$/, '').slice(0, 100);
    candidate('title', 'Título', compactTitle.split('+'));
    const start = lines.findIndex((l) => /coment[aá]rios\s+pr[eé]/i.test(l));
    const notes =
      start >= 0
        ? lines.slice(start + 1)
        : lines.slice(lines.findIndex((l) => /^[-•]\s*aquecer/i.test(l)));
    const end = notes.findIndex((l) => !/^[-•–]/.test(l));
    candidate(
      'notes',
      'Comentários pré-atividade',
      notes.slice(0, end < 0 ? undefined : end),
    );
    const meters = (rows: SwimSeries[]) =>
      rows.reduce((n, r) => n + r.reps * r.meters, 0);
    const planned = /dist[aâ]ncia\s+(\d[\d.]*)\s*m/i.exec(text);
    const total = planned ? Number(planned[1].replaceAll('.', '')) : undefined;
    const chosen =
      choices.find((c) => c.id === source) ??
      choices.find((c) => meters(c.series) === total) ??
      choices[0];
    if (chosen) {
      series.push(...chosen.series);
      notice =
        (total ? 'Distância planejada: ' + total + ' m. ' : '') +
        'Descansos ausentes na imagem. Revise antes de enviar.';
      if (choices.length > 1 && !source)
        issues.push('Escolha a prescrição que deseja usar antes de aplicar.');
      if (series.reduce((sum, r) => sum + r.reps, 0) > 100)
        issues.push('Limite de 100 etapas excedido');
    } else
      issues.push(
        'Revise o título e os comentários no texto reconhecido para identificar as séries.',
      );
  } else if (table) {
    let declaredTotal: number | undefined;
    for (const line of lines) {
      const value = normalize(line)
        .replace(/^[•*-]\s*/, '')
        .replace(/(\d)\.(?=\d{3}\b)/g, '$1')
        .replace(/\bmetros?\b/g, 'm')
        .replace(/\b(?:segundos?|seg)\b/g, 's')
        .replace(/(\d)\s*(?:″|”|")/g, '$1 s');
      const heading = /^dia\s+\d+\s*[-–—:]\s*[^()]+\((\d+)\s*m\)$/.exec(value);
      if (heading && !/[x×]\s*\d/i.test(value)) {
        swimName = line.replace(/^[•*-]\s*/, '').slice(0, 100);
        declaredTotal = Number(heading[1]);
        continue;
      }
      const total = /^total\s*[:|]?\s*(\d+)\s*m$/.exec(value);
      if (total) {
        declaredTotal = Number(total[1]);
        continue;
      }
      if (/^(?:data\s*:\s*)?\d{2}\/\d{2}\/\d{4}$/.test(value)) continue;
      if (!/\d/.test(value) && !/^total/.test(value)) continue;
      const row =
        /^(\d+)\s*[x×]\s*(\d+)\s*m(?:\s*[|;]?\s*(\d+)\s*m)?\s*[-–|;,]?\s*(?:(?:com\s+)?(?:descanso|pausa|intervalo)\s*(?:de|:)?\s*)?(\d+)\s*s(?:\s+de\s+(?:descanso|pausa))?$/.exec(
          value.replace(
            /^(?:aquecimento|desaquecimento|bloco\s+\d+)\s*[:–—-]?\s+(?=\d+\s*[x×])/i,
            '',
          ),
        );
      if (!row) {
        issues.push(line);
        continue;
      }
      const [, reps, meters, volume, rest] = row.map(Number);
      if (
        !reps ||
        !meters ||
        (row[3] !== undefined && reps * meters !== volume) ||
        rest > 3600
      ) {
        issues.push(line);
        continue;
      }
      series.push({ reps, meters, rest });
    }
    if (
      declaredTotal !== undefined &&
      declaredTotal !== series.reduce((sum, r) => sum + r.reps * r.meters, 0)
    )
      issues.push(
        'Total informado: ' +
          declaredTotal +
          ' m. Soma das séries: ' +
          series.reduce((sum, r) => sum + r.reps * r.meters, 0) +
          ' m.',
      );
    if (
      series.reduce((sum, r) => sum + r.reps * (r.rest ? 2 : 1), 0) -
        (series.at(-1)?.rest ? 1 : 0) >
      100
    )
      issues.push('Limite de 100 etapas excedido');
  }
  const steps: { intensity: string; minutes: number }[] = [];
  const runSteps: RunStep[] = [];
  let runName = '';
  const details = lines.findIndex((l) => /^detalhes do treino/i.test(l));
  const pacedRun =
    sport === 'RUNNING' && details !== -1 && /min\s*\/\s*km/i.test(text);
  if (pacedRun) {
    runName =
      lines
        .slice(0, details)
        .find((l) => /\bcorrida\b/i.test(l) && !/^corrida$/i.test(l))
        ?.slice(0, 100) ?? '';
    const summaryIndex = lines.findIndex((l) =>
      /\d+:\d{2}:\d{2}[.,]?\s+\d/.test(l),
    );
    if (!runName && summaryIndex > 0)
      runName =
        lines
          .slice(0, summaryIndex)
          .reverse()
          .find(
            (l) =>
              /\p{L}{2,}/u.test(l) && !/repete|inserir|feira|enviar/i.test(l),
          )
          ?.slice(0, 100) ?? '';
    let repeat = 1;
    let block: RunStep[] = [];
    let heading: string | undefined;
    const phases = ['Aquecer', 'Moderado', 'Recuperar', 'Desaquecer'] as const;
    function finishBlock() {
      if (repeat > 1 && !block.length)
        issues.push('Bloco de repetição sem etapas.');
      if (runSteps.length + repeat * block.length > 100)
        issues.push('Limite de 100 etapas excedido.');
      else for (let n = 0; n < repeat; n++) runSteps.push(...block);
      repeat = 1;
      block = [];
    }
    for (const [index, line] of lines.entries()) {
      if (index <= details) continue;
      if (/^repetir\b/i.test(line)) {
        finishBlock();
        const count = /^repetir\s+(\d+)\s+vez(?:es)?$/i.exec(line);
        if (!count || +count[1] < 1 || +count[1] > 100) issues.push(line);
        else repeat = Number(count[1]);
        continue;
      }
      // A custom heading is identified by its position immediately above a
      // distance/pace row. Its wording is independent of Garmin intensity.
      const followingDistance = /^\d+(?:[.,]\d+)?\s*(?:km|m)\b/i.test(
        lines[index + 1] ?? '',
      );
      const header =
        /^(?:(\d*\s*[.)-])\s*)?(\p{L}[\p{L}\d ’'()/–-]{0,99})$/u.exec(line);
      const knownHeading =
        /^(etapa|aquecer|moderado|recuperar|desaquecer)$/i.test(
          header?.[2] ?? '',
        );
      if (
        header &&
        (knownHeading ||
          (followingDistance &&
            !/^(?:zon[ae]\b|z\d|detalhes do treino)/i.test(header[2])))
      ) {
        if (heading) issues.push('Etapa sem distância ou ritmo: ' + heading);
        if (
          !header[1] &&
          (repeat > 1 || /^(aquecer|desaquecer)$/i.test(header[2]))
        )
          finishBlock();
        heading = header[2];
        continue;
      }
      if (!/min\s*\/\s*km/i.test(line)) continue;
      if (!heading && repeat > 1)
        issues.push('Confira a etapa do bloco correspondente a ' + line);
      const label = heading && !/^etapa$/i.test(heading) ? heading : undefined;
      const phase = phases.find(
        (p) => p.toLowerCase() === heading?.toLowerCase(),
      );
      heading = undefined;
      const m =
        /^(\d+(?:[.,]\d+)?)\s*(km|m)\s*(?:\(9\s+|[^\d]*?)(\d{1,2}:[0-5]\d)\s*[-–—]\s*(\d{1,2}:[0-5]\d)\s*min\s*\/\s*km$/i.exec(
          line,
        );
      if (!m) {
        issues.push(line);
        continue;
      }
      const meters =
        Number(m[1].replace(',', '.')) *
        (m[2].toLowerCase() === 'km' ? 1000 : 1);
      const seconds = (v: string) =>
        Number(v.split(':')[0]) * 60 + Number(v.split(':')[1]);
      if (
        !Number.isInteger(meters) ||
        meters <= 0 ||
        Math.min(seconds(m[3]), seconds(m[4])) === 0
      ) {
        issues.push(line);
        continue;
      }
      const [fast, slow] = [m[3], m[4]].sort((a, b) => seconds(a) - seconds(b));
      const zone = lines[index + 1]?.match(
        /^(?:zone|zona)\s+\d[a-c]?(?:\s*[-–]\s*(?:zone|zona)\s+\d[a-c]?)?$/i,
      )?.[0];
      block.push({
        meters,
        fast,
        slow,
        ...(zone && { zone }),
        ...(phase && { phase }),
        ...(!phase && label && { label }),
      });
    }
    finishBlock();
    if (heading || !runSteps.length)
      issues.push('Confira as etapas e suas faixas de ritmo.');
    const summary = lines
      .slice(0, details)
      .join(' ')
      .match(/\d+:\d{2}:\d{2}[.,]?\s+(\d+(?:[.,]\d+)?)\s*km/i);
    if (
      summary &&
      Math.round(Number(summary[1].replace(',', '.')) * 1000) !==
        runSteps.reduce((n, r) => n + r.meters, 0)
    )
      issues.push(
        'A distância das etapas difere do total do treino. Confira se a imagem inclui todas as etapas.',
      );
  }
  if (!table && !pacedRun)
    for (const line of lines) {
      const value = normalize(line).replace(/^[•–-]\s*/, '');
      if (
        !/\d/.test(value) ||
        /^(?:data\s*:\s*)?\d{2}\/\d{2}\/\d{4}$/.test(value)
      )
        continue;
      const repeat = /^(\d+)\s*[x×]\s*/.exec(value);
      const count = repeat ? Number(repeat[1]) : 1;
      const parts = value
        .slice(repeat?.[0].length ?? 0)
        .replace(/^\((.*)\)$/, '$1')
        .split(/\s*\+\s*/);
      const block: typeof steps = [];
      for (const part of parts) {
        const duration =
          /\b(\d+)\s*(min(?:uto)?s?\b|['′](?!')|h(?:oras?)?\b)/.exec(part);
        if (!duration) break;
        const remainder = part.replace(duration[0], '');
        if (/\d|[×%/]|\brepetir\b/.test(remainder)) break;
        const minutes =
          Number(duration[1]) * (duration[2].startsWith('h') ? 60 : 1);
        if (minutes < 1 || minutes > (sport === 'LAP_SWIMMING' ? 59 : 600))
          break;
        const intensity = /desaqu|volta.*calma/.test(part)
          ? 'COOLDOWN'
          : /\baquec/.test(part)
            ? 'WARMUP'
            : /recuper|descanso|pausa/.test(part)
              ? 'RECOVERY'
              : 'ACTIVE';
        block.push({ intensity, minutes });
      }
      if (
        !count ||
        block.length !== parts.length ||
        steps.length + count * block.length > 100
      ) {
        issues.push(line);
        continue;
      }
      for (let i = 0; i < count; i++) steps.push(...block);
    }
  const name = lines.find((line) => !/\d/.test(line))?.slice(0, 100) ?? '';
  const dates = [...new Set(text.match(/\b\d{2}\/\d{2}\/\d{4}\b/g))];
  const iso =
    dates.length === 1 ? dates[0].split('/').reverse().join('-') : screenDate;
  const parsed = new Date(iso + 'T00:00:00Z');
  const date =
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().startsWith(iso + 'T')
      ? iso
      : '';
  return {
    name: pacedRun ? runName : table ? swimName : name,
    runSteps,
    steps: table ? [] : steps,
    choices,
    notice,
    series,
    issues,
    table,
    date,
  };
}
