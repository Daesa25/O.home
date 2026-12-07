'use client';
/**
 * TRPG 캐릭터의 「정보」 탭(게이지·능력치 칸·이름-값 칸)과 「기능」 탭(기능치 목록) — 보기와 편집.
 * CoC 7판을 기준으로 잡았지만 이름·약어·값은 모두 직접 적는 칸이라 다른 룰에도 쓸 수 있다.
 */
import React, { useState } from 'react';
import type { TrpgChar, TcGauge, TcStatBox, TcPair, TcSkill } from '@/lib/tcharStore';
import { patchAt, removeAt } from '@/components/owner/shared';
import { KInput, KStep, KTextarea } from '@/components/ui/Kit';
import { useToast } from '@/components/ui/Toast';

/* ---------- 기본 목록 ---------- */

/** CoC 7판 기본 기능과 기본치 — 「언어(모국어)」는 EDU, 「회피」는 DEX÷2 라서 0으로 두었으니 직접 맞춰 주세요 */
export const COC_SKILLS: [string, number][] = [
  ['감정', 5], ['고고학', 1], ['관찰력', 25], ['근접전(격투)', 25], ['기계수리', 10], ['도약', 20], ['듣기', 20],
  ['말재주', 5], ['매혹', 15], ['법률', 5], ['변장', 5], ['사격(권총)', 20], ['사격(라/산)', 25], ['설득', 10],
  ['손놀림', 10], ['수영', 20], ['승마', 5], ['심리학', 10], ['언어(모국어)', 0], ['역사', 5], ['열쇠공', 1],
  ['오르기', 20], ['오컬트', 5], ['위협', 15], ['은밀행동', 20], ['응급처치', 30], ['의료', 1], ['인류학', 1],
  ['자동차 운전', 20], ['자료조사', 20], ['자연', 10], ['재력', 0], ['전기수리', 10], ['정신분석', 1],
  ['중장비 조작', 1], ['추적', 10], ['크툴루 신화', 0], ['투척', 20], ['항법', 10], ['회계', 5], ['회피', 0], ['컴퓨터 사용', 5],
];
const COC_STATS: [string, string][] = [
  ['근력', 'STR'], ['건강', 'CON'], ['크기', 'SIZ'], ['민첩성', 'DEX'], ['외모', 'APP'], ['지능', 'INT'], ['정신력', 'POW'], ['교육', 'EDU'],
];
const COC_GAUGES: [string, string][] = [['체력', 'HP'], ['마력', 'MP'], ['이성', 'SAN'], ['행운', 'LUK']];
const ABBR: Record<string, string> = {
  근력: 'STR', 건강: 'CON', 크기: 'SIZ', 체격: 'SIZ', 민첩: 'DEX', 민첩성: 'DEX', 외모: 'APP', 지능: 'INT', 정신력: 'POW', 교육: 'EDU', 행운: 'LUK',
};

/** 예전 「능력치 막대」(이름·값만 있던 방식)를 능력치 칸으로 옮긴다 — 이름으로 약어를 짐작한다 */
export function legacyToBoxes(stats: { name: string; value: number }[]): TcStatBox[] {
  return stats.map(s => ({ name: s.name, abbr: ABBR[s.name.trim()] ?? '', value: s.value }));
}

const half = (v: number) => Math.floor(v / 2);
const fifth = (v: number) => Math.floor(v / 5);
const pad2 = (n: number) => (n < 10 ? '0' : '') + n;

/* ---------- 보기 ---------- */

export function TcInfoView({ c }: { c: TrpgChar }) {
  const gauges = c.gauges ?? [];
  const boxes = c.statBoxes ?? (c.stats?.length ? legacyToBoxes(c.stats) : []);
  const extras = c.extras ?? [];
  if (!gauges.length && !boxes.length && !extras.length) return <p className="hint">아직 정보가 없습니다</p>;
  return (
    <div className="tc-info">
      {gauges.length > 0 && (
        <div className="tc-gauges">
          {gauges.map((g, i) => {
            const pct = g.max > 0 ? Math.min(100, Math.max(0, (g.cur / g.max) * 100)) : 0;
            return (
              <div className="tc-gauge" key={i}>
                <div className="tc-g-top"><span>{g.name}{g.abbr && <em>{g.abbr}</em>}</span><b>{g.cur} / {g.max}</b></div>
                <div className="tc-g-bar"><i style={{ width: `${pct}%`, animationDelay: `${0.15 + i * 0.05}s` }} /></div>
              </div>
            );
          })}
        </div>
      )}
      {boxes.length > 0 && (
        <div className="tc-boxes">
          {boxes.map((b, i) => (
            <div className="tc-box" key={i}>
              <span className="tc-box-n">{b.name}{b.abbr && <em>{b.abbr}</em>}</span>
              <b className="tc-box-v">{b.value}</b>
              <span className="tc-box-s"><i>{half(b.value)}</i><i>{fifth(b.value)}</i></span>
            </div>
          ))}
        </div>
      )}
      {extras.length > 0 && (
        <div className="tc-extras">
          {extras.map((e, i) => (
            <div className="tc-box tc-box--pair" key={i}><span className="tc-box-n">{e.label}</span><b className="tc-box-v">{e.value}</b></div>
          ))}
        </div>
      )}
    </div>
  );
}

export function TcSkillsView({ skills }: { skills: TcSkill[] }) {
  if (!skills.length) return <p className="hint">아직 기능이 없습니다</p>;
  return (
    <ul className="tc-skills">
      {skills.map((s, i) => (
        <li key={i} className={s.value !== s.base ? 'on' : ''}>
          <span className="tc-sk-n">{s.name}<em>({pad2(s.base)}%)</em></span>
          <i className="tc-sk-dots" />
          <b>{s.value}</b>
          <small>{half(s.value)}·{fifth(s.value)}</small>
        </li>
      ))}
    </ul>
  );
}

/* ---------- 편집 ---------- */

type Fn<T> = (fn: (v: T[]) => T[]) => void;

export function TcInfoEditor({ gauges, boxes, extras, onGauges, onBoxes, onExtras }: {
  gauges: TcGauge[]; boxes: TcStatBox[]; extras: TcPair[]; onGauges: Fn<TcGauge>; onBoxes: Fn<TcStatBox>; onExtras: Fn<TcPair>;
}) {
  return (
    <div className="ed-body">
      <div className="ed-card">
        <div className="ed-card-h"><b>게이지</b><span>체력 HP 12 / 13 처럼 막대로 보여요 — 비우면 숨겨져요</span></div>
        {gauges.map((g, i) => (
          <div className="cx-row" key={i}>
            <KInput placeholder="이름 (예: 체력)" value={g.name} onChange={e => { const x = e.target.value; onGauges(gs => patchAt(gs, i, { name: x })); }} />
            <KInput placeholder="약어 (HP)" value={g.abbr ?? ''} style={{ maxWidth: 90 }} onChange={e => { const x = e.target.value; onGauges(gs => patchAt(gs, i, { abbr: x })); }} />
            <span className="cx-lb">현재</span>
            <KStep value={g.cur} min={0} max={9999} step={1} onChange={x => onGauges(gs => patchAt(gs, i, { cur: x }))} />
            <span className="cx-lb">최대</span>
            <KStep value={g.max} min={0} max={9999} step={1} onChange={x => onGauges(gs => patchAt(gs, i, { max: x }))} />
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => onGauges(gs => removeAt(gs, i))}>삭제</button>
          </div>
        ))}
        <div className="cx-row">
          <button type="button" className="btn btn-ghost cx-mini" onClick={() => onGauges(gs => [...gs, { name: '', cur: 10, max: 10 }])}>＋ 게이지 추가</button>
          <button type="button" className="btn btn-ghost cx-mini"
            onClick={() => onGauges(gs => [...gs, ...COC_GAUGES.filter(([n]) => !gs.some(g => g.name === n)).map(([name, abbr]) => ({ name, abbr, cur: 10, max: 10 }))])}>CoC 기본 게이지(체력·마력·이성·행운) 채우기</button>
        </div>
      </div>

      <div className="ed-card">
        <div className="ed-card-h"><b>능력치 칸</b><span>값을 넣으면 절반 · 1/5 값은 자동으로 계산돼요</span></div>
        {boxes.map((b, i) => (
          <div className="cx-row" key={i}>
            <KInput placeholder="이름 (예: 근력)" value={b.name} onChange={e => { const x = e.target.value; onBoxes(bs => patchAt(bs, i, { name: x })); }} />
            <KInput placeholder="약어 (STR)" value={b.abbr ?? ''} style={{ maxWidth: 90 }} onChange={e => { const x = e.target.value; onBoxes(bs => patchAt(bs, i, { abbr: x })); }} />
            <span className="cx-lb">값</span>
            <KStep value={b.value} min={0} max={999} step={5} onChange={x => onBoxes(bs => patchAt(bs, i, { value: x }))} />
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => onBoxes(bs => removeAt(bs, i))}>삭제</button>
          </div>
        ))}
        <div className="cx-row">
          <button type="button" className="btn btn-ghost cx-mini" onClick={() => onBoxes(bs => [...bs, { name: '', abbr: '', value: 50 }])}>＋ 능력치 추가</button>
          <button type="button" className="btn btn-ghost cx-mini"
            onClick={() => onBoxes(bs => [...bs, ...COC_STATS.filter(([n]) => !bs.some(b => b.name === n)).map(([name, abbr]) => ({ name, abbr, value: 50 }))])}>CoC 기본 능력치 8개 채우기</button>
        </div>
      </div>

      <div className="ed-card">
        <div className="ed-card-h"><b>이름-값 칸</b><span>체구 +2, DB +1D6, 이동력 9 처럼 값만 보여줄 칸</span></div>
        {extras.map((x, i) => (
          <div className="cx-row" key={i}>
            <KInput placeholder="이름 (예: 체구)" value={x.label} onChange={e => { const v = e.target.value; onExtras(es => patchAt(es, i, { label: v })); }} />
            <KInput placeholder="값 (예: +2)" value={x.value} onChange={e => { const v = e.target.value; onExtras(es => patchAt(es, i, { value: v })); }} />
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => onExtras(es => removeAt(es, i))}>삭제</button>
          </div>
        ))}
        <div><button type="button" className="btn btn-ghost cx-mini" onClick={() => onExtras(es => [...es, { label: '', value: '' }])}>＋ 칸 추가</button></div>
      </div>
    </div>
  );
}

export function TcSkillsEditor({ skills, onSkills }: { skills: TcSkill[]; onSkills: Fn<TcSkill> }) {
  const toast = useToast();
  const [bulk, setBulk] = useState(false);
  const [text, setText] = useState('');

  /** 「이름 기본치 현재값」 또는 「이름 값」 한 줄씩 — 현재값을 안 적으면 기본치와 같게 */
  const applyBulk = () => {
    const rows: TcSkill[] = [];
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const m = line.match(/^(.*?)[\s,:：\t]+(\d+)(?:%)?(?:[\s,:：\t]+(\d+)(?:%)?)?$/);
      if (!m) continue;
      const base = Number(m[2]);
      rows.push({ name: m[1].trim(), base, value: m[3] !== undefined ? Number(m[3]) : base });
    }
    if (!rows.length) { toast('읽을 수 있는 줄이 없어요 — 「관찰력 25 35」 처럼 적어 주세요'); return; }
    onSkills(ss => {
      const next = ss.slice();
      for (const r of rows) {
        const at = next.findIndex(x => x.name === r.name);
        if (at >= 0) next[at] = r; else next.push(r);
      }
      return next;
    });
    setText('');
    setBulk(false);
    toast(`${rows.length}개 기능을 반영했어요`);
  };

  return (
    <div className="ed-card">
      <div className="ed-card-h"><b>기능</b><span>값이 기본치보다 높으면 보기 화면에서 굵게 나와요 · 절반 · 1/5 값은 자동 계산</span></div>
      <div className="cx-row">
        <button type="button" className="btn btn-ghost cx-mini" onClick={() => onSkills(ss => [...ss, { name: '', base: 0, value: 0 }])}>＋ 기능 추가</button>
        <button type="button" className="btn btn-ghost cx-mini"
          onClick={() => onSkills(ss => [...ss, ...COC_SKILLS.filter(([n]) => !ss.some(s => s.name === n)).map(([name, base]) => ({ name, base, value: base }))])}>CoC 7판 기본 기능 채우기</button>
        <button type="button" className={`btn btn-ghost cx-mini${bulk ? ' is-on' : ''}`} onClick={() => setBulk(b => !b)}>여러 줄 붙여넣기</button>
      </div>
      {bulk && (
        <div className="cx-urlbox">
          <KTextarea placeholder={'한 줄에 하나씩 — 이름 기본치 현재값\n관찰력 25 35\n도약 20\n(이미 있는 기능은 값이 바뀌어요)'} value={text} style={{ minHeight: 120 }}
            onChange={e => setText(e.target.value)} />
          <div className="cx-row">
            <button type="button" className="btn btn-dark cx-mini" onClick={applyBulk}>반영하기</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { setBulk(false); setText(''); }}>닫기</button>
          </div>
        </div>
      )}
      {skills.map((s, i) => (
        <div className="cx-row tc-skrow" key={i}>
          <KInput placeholder="기능 이름" value={s.name} onChange={e => { const x = e.target.value; onSkills(ss => patchAt(ss, i, { name: x })); }} />
          <span className="cx-lb">기본</span>
          <KStep value={s.base} min={0} max={999} step={1} onChange={x => onSkills(ss => patchAt(ss, i, { base: x }))} />
          <span className="cx-lb">현재</span>
          <KStep value={s.value} min={0} max={999} step={1} onChange={x => onSkills(ss => patchAt(ss, i, { value: x }))} />
          <button type="button" className="btn btn-ghost cx-mini" onClick={() => onSkills(ss => removeAt(ss, i))}>삭제</button>
        </div>
      ))}
    </div>
  );
}
