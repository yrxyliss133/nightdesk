export type CardState = 'backlog' | 'active' | 'stalled' | 'done' | 'archived'

export const STATE_ORDER: CardState[] = ['active', 'backlog', 'stalled', 'done', 'archived']

export const STATE_LABEL: Record<CardState, string> = {
  backlog: '待启',
  active: '进行',
  stalled: '停滞',
  done: '完成',
  archived: '封存',
}

/** 领域色只记「角色」，具体 hex 由主题给（见 index.css 的 --c-*） */
export type AreaColor = 'accent' | 'cool' | 'quiet' | 'warm' | 'plain'

export const COLOR_HEX: Record<AreaColor, string> = {
  accent: 'var(--c-accent)',
  cool: 'var(--c-cool)',
  quiet: 'var(--c-quiet)',
  warm: 'var(--c-warm)',
  plain: 'var(--c-plain)',
}

/** 领域的五个颜色角色，顺序就是新建领域时的默认取值顺序 */
export const AREA_COLORS: AreaColor[] = ['accent', 'cool', 'quiet', 'warm', 'plain']

export type Theme = 'lavender' | 'warm' | 'green' | 'graphite'

export const THEME_ORDER: Theme[] = ['lavender', 'warm', 'green', 'graphite']

export const THEME_LABEL: Record<Theme, string> = {
  lavender: '薰衣草',
  warm: '暖橙',
  green: '自然绿',
  graphite: '灰黑',
}

export interface Area {
  id: string
  name: string
  color: AreaColor
}

export interface Project {
  id: string
  areaId: string
  name: string
  /** 下次触碰的默认节奏（天） */
  cadence: number
}

export interface Card {
  id: string
  title: string
  note: string
  state: CardState
  projectId: string | null
  nextTouch: string | null
  spent: string
  createdAt: string
  touchedAt: string | null
}

export interface Material {
  id: string
  text: string
  from?: string
  createdAt: string
}

export interface DB {
  areas: Area[]
  projects: Project[]
  cards: Card[]
  materials: Material[]
}

export const INBOX = 'inbox'

/* ── 时间工具 ── */
export const iso = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return z.toISOString().slice(0, 10)
}
export const today = () => iso(new Date())

export const addDays = (days: number, from = new Date()) => {
  const d = new Date(from)
  d.setDate(d.getDate() + days)
  return iso(d)
}

export const diffDays = (dateStr: string) => {
  const a = new Date(dateStr + 'T00:00:00')
  const b = new Date(today() + 'T00:00:00')
  return Math.round((a.getTime() - b.getTime()) / 86400000)
}

/** 静默顺延的口语表达：不出现「逾期」二字 */
export const humanDate = (dateStr: string | null) => {
  if (!dateStr) return '未安排'
  const d = diffDays(dateStr)
  if (d === 0) return '今天'
  if (d === 1) return '明天'
  if (d === 2) return '后天'
  if (d === -1) return '昨天'
  if (d < 0) return `${-d} 天前`
  if (d <= 30) return `${d} 天后`
  return dateStr.slice(5).replace('-', '/')
}

export const uid = () => Math.random().toString(36).slice(2, 9)

const LEGACY_COLOR: Record<string, AreaColor> = {
  /* 最早一版 */
  ochre: 'accent',
  steel: 'cool',
  moss: 'quiet',
  mauve: 'warm',
  iron: 'plain',
  /* 薰衣草版 */
  lavender: 'accent',
  blue: 'cool',
  teal: 'quiet',
  rose: 'warm',
  gray: 'plain',
}

/** 旧存档的领域色名（ochre/steel/moss…）映射到新名，避免色块变透明 */
const migrate = (db: DB): DB => ({
  ...db,
  areas: db.areas.map((a) => ({
    ...a,
    color: COLOR_HEX[a.color as AreaColor] ? a.color : LEGACY_COLOR[a.color] ?? 'plain',
  })),
})

export const areaColorOf = (db: DB, projectId: string | null): string => {
  if (!projectId) return COLOR_HEX.plain
  const p = db.projects.find((x) => x.id === projectId)
  if (!p) return COLOR_HEX.plain
  const a = db.areas.find((x) => x.id === p.areaId)
  return a ? COLOR_HEX[a.color] ?? COLOR_HEX.plain : COLOR_HEX.plain
}

/* ── 一行录入解析 ──
   示例：查第三节文献 @写作 ~2h ?下周三
*/
export interface Parsed {
  title: string
  projectId: string | null
  nextTouch: string | null
  spent: string
  projectName?: string
}

const WEEKDAY: Record<string, number> = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0,
}

export const parseQuickAdd = (raw: string, db: DB): Parsed => {
  let s = raw.trim()
  let projectId: string | null = null
  let projectName: string | undefined
  let spent = ''
  let nextTouch: string | null = null

  const at = s.match(/@(\S+)/)
  if (at) {
    const q = at[1]
    const p =
      db.projects.find((x) => x.name === q) ??
      db.projects.find((x) => x.name.includes(q) || q.includes(x.name))
    if (p) {
      projectId = p.id
      projectName = p.name
      nextTouch = addDays(p.cadence)
      s = s.replace(at[0], ' ')
    }
    // 认不出来的 @ 留着当正文，不静默吃掉
  }

  const tilde = s.match(/~(\S+)/)
  if (tilde) {
    spent = tilde[1]
    s = s.replace(tilde[0], ' ')
  }

  const q = s.match(/\?(\S+)/)
  if (q) {
    const t = q[1]
    let hit = true
    if (t === '今天') nextTouch = today()
    else if (t === '明天') nextTouch = addDays(1)
    else if (t === '后天') nextTouch = addDays(2)
    else if (t === '下周') nextTouch = addDays(7)
    else if (t === '下月') nextTouch = addDays(30)
    else {
      const w = t.match(/^周([一二三四五六日天])$/)
      const n = t.match(/^(\d+)天后$/)
      if (w) {
        const target = WEEKDAY[w[1]]
        const cur = new Date().getDay()
        let delta = (target - cur + 7) % 7
        if (delta === 0) delta = 7
        nextTouch = addDays(delta)
      } else if (n) {
        nextTouch = addDays(Number(n[1]))
      } else {
        hit = false
      }
    }
    if (hit) s = s.replace(q[0], ' ')
  }

  return {
    title: s.replace(/\s+/g, ' ').trim(),
    projectId,
    projectName,
    nextTouch,
    spent,
  }
}

/* ── 示例数据：虚构人物的一天，覆盖多类事务，不指向任何真实项目 ── */
export const seed = (): DB => {
  const t = today()
  const mk = (
    title: string,
    projectId: string | null,
    state: CardState,
    nextTouch: string | null,
    note: string,
    spent = '',
  ): Card => ({
    id: uid(),
    title,
    note,
    state,
    projectId,
    nextTouch,
    spent,
    createdAt: t,
    touchedAt: state === 'backlog' ? null : t,
  })

  return {
    areas: [
      { id: 'a1', name: '工作', color: 'cool' },
      { id: 'a2', name: '学习', color: 'quiet' },
      { id: 'a3', name: '家庭', color: 'warm' },
      { id: 'a4', name: '健康', color: 'plain' },
      { id: 'a5', name: '兴趣', color: 'accent' },
    ],
    projects: [
      { id: 'p1', areaId: 'a1', name: '季度汇报', cadence: 7 },
      { id: 'p2', areaId: 'a1', name: '客户对接', cadence: 14 },
      { id: 'p3', areaId: 'a2', name: '数据分析课', cadence: 7 },
      { id: 'p4', areaId: 'a3', name: '搬家准备', cadence: 30 },
      { id: 'p5', areaId: 'a3', name: '猫', cadence: 7 },
      { id: 'p6', areaId: 'a4', name: '体检与运动', cadence: 14 },
      { id: 'p7', areaId: 'a5', name: '阳台木工', cadence: 30 },
    ],
    cards: [
      mk(
        'Q3 汇报：三个渠道的留存曲线合成一页',
        'p1',
        'active',
        t,
        '别放全部指标，只留三条能解释的曲线。\n结论先写，数据后置；图下不写标题，标题写论断。',
        '1h10m',
      ),
      mk(
        '给青柚那边回一封确认邮件',
        'p2',
        'active',
        t,
        '确认交付日期和对接人，别在群里回，走邮件。\n抄送只留两个真正要动的人。',
        '20m',
      ),
      mk(
        '找搬家公司，问清楼层费和超重费',
        'p4',
        'active',
        t,
        '三家里挑两家上门看，别只看报价单。\n要问：有没有电梯、几楼、钢琴和大件怎么算。',
        '15m',
      ),
      mk(
        '第 4 周作业：同一份数据做两种分组对比',
        'p3',
        'active',
        addDays(2),
        '只写一种也能交，但要写清为什么选这个分组、差别到底在哪。',
        '50m',
      ),
      mk(
        '预约周六上午体检，记得空腹',
        'p6',
        'active',
        addDays(3),
        '前一晚 8 点后不进食，水可以喝。\n带医保卡和一张纸记要问医生的问题。',
        '',
      ),
      mk(
        '带麻薯去打第三针',
        'p5',
        'backlog',
        addDays(4),
        '打完在诊所待 30 分钟再走，回家观察两天精神。',
      ),
      mk(
        '给书架补两块隔板（松木 18mm）',
        'p7',
        'backlog',
        addDays(6),
        '先量三遍层高再买料，上次多买了半张板还堆在阳台。',
      ),
      mk(
        '清一遍上半年会议纪要里的待办残渣',
        'p1',
        'backlog',
        addDays(9),
        '只留还能执行的，其余直接删。删之前把要留的抄进这里，别留原文。',
      ),
      mk(
        '把储物间的纸箱按房间标号',
        null,
        'backlog',
        null,
        '标号写到侧面不是顶面，堆起来才看得见。',
      ),
      mk(
        '统计课：假设检验那节重看一遍',
        'p3',
        'stalled',
        addDays(-11),
        '停了两周。不是看不懂，是不想承认当时囫囵吞过去了。\n先放着，别催。',
      ),
      mk(
        '那把没做完的椅子',
        'p7',
        'stalled',
        addDays(-8),
        '榫卯开错两毫米，一想到要重开就不想动。\n也许接受这一点，改成矮凳更好收。',
      ),
      mk(
        '步数目标从 6000 调到 8000',
        'p6',
        'done',
        addDays(-5),
        '只改工作日，周末不设目标。',
      ),
      mk(
        '换掉厨房那只漏水的龙头',
        'p4',
        'done',
        addDays(-2),
        '',
      ),
      mk(
        '去年的年度总结（归档留底）',
        'p1',
        'archived',
        null,
        '留着当模板，结构比内容有用，不再改。',
      ),
    ],
    materials: [
      {
        id: uid(),
        text: '清单不要超过一屏。超了说明该归档，不是该加班。',
        createdAt: t,
      },
      {
        id: uid(),
        text: '买料前先量三遍——这句话对家具和对计划都成立。',
        from: 'p7',
        createdAt: t,
      },
      {
        id: uid(),
        text: '医生说的事记到纸上，手机备忘录太容易被别的东西盖住。',
        createdAt: t,
      },
    ],
  }
}

const KEY = 'nightdesk.v1'
/* 示例数据版本：值一变，老存档第一次打开就被新的示例覆盖（想保住自己的数据，先导出 JSON） */
const SEED_KEY = 'nightdesk.seed'
const SEED_VERSION = '2'

export const load = (): DB => {
  try {
    if (localStorage.getItem(SEED_KEY) !== SEED_VERSION) {
      const fresh = seed()
      localStorage.setItem(SEED_KEY, SEED_VERSION)
      save(fresh)
      return fresh
    }
    const raw = localStorage.getItem(KEY)
    if (!raw) return seed()
    const db = JSON.parse(raw) as DB
    if (!db.cards || !db.areas) return seed()
    return migrate(db)
  } catch {
    return seed()
  }
}

export const save = (db: DB) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(db))
  } catch {
    /* 忽略配额错误 */
  }
}
