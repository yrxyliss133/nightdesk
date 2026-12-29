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

/* ── 示例数据：贴着你的三个真实项目 ── */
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
      { id: 'a1', name: '写作', color: 'accent' },
      { id: 'a2', name: '项目', color: 'cool' },
      { id: 'a3', name: '学习', color: 'quiet' },
      { id: 'a4', name: '线上', color: 'warm' },
      { id: 'a5', name: '生活', color: 'plain' },
    ],
    projects: [
      { id: 'p1', areaId: 'a1', name: '夜行记·长篇', cadence: 7 },
      { id: 'p2', areaId: 'a2', name: 'LITTE 引擎', cadence: 30 },
      { id: 'p3', areaId: 'a2', name: '幕间 mujian-ui', cadence: 30 },
      { id: 'p4', areaId: 'a3', name: '技术书精读', cadence: 7 },
      { id: 'p5', areaId: 'a3', name: '英语长文', cadence: 7 },
      { id: 'p6', areaId: 'a4', name: '证件事务', cadence: 90 },
      { id: 'p7', areaId: 'a5', name: '家里杂事', cadence: 30 },
    ],
    cards: [
      mk(
        '云服务器续费（3 天后到期）',
        'p6',
        'active',
        t,
        '到期日写进标题，别指望日历提醒。\n续一年，先把快照打一份再操作。',
        '10m',
      ),
      mk(
        '编译器短指令：file / log 的别名表',
        'p2',
        'active',
        t,
        'file → touch，log → cat。别名表放配置文件，不要硬编码进编译器。\n前缀符号先定：@ 变量 / # 指令 / ? 条件。',
        '2h',
      ),
      mk(
        '技术书第 4 章：光栅化，读完做一页笔记',
        'p4',
        'active',
        t,
        '只读 40 分钟，超时就停。\n笔记只写「我原来想错了什么」，不抄书。',
        '40m',
      ),
      mk(
        '第三章：让主角第一次看见那座塔',
        'p1',
        'active',
        t,
        '塔不要写成地标，写成一个他一直绕开的方向。\n先从气味入手：铁锈、湿纸、旧报纸的霉。\n\n他绕了三圈才承认自己在找入口。',
        '45m',
      ),
      mk(
        'canvas 缩放状态持久化',
        'p3',
        'active',
        addDays(2),
        '位置和缩放都存进 IndexedDB，key 用 projectId + nodeId。\n重进时如果节点在视口外，自动 fit 一次。',
        '1h20m',
      ),
      mk(
        '英语长文：这周 3 篇归档，生词合并成一张表',
        'p5',
        'backlog',
        addDays(3),
        '不背单词，只挑「反复出现但我读不顺」的几个。',
      ),
      mk(
        '重排第二章的时间线',
        'p1',
        'backlog',
        addDays(4),
        '现在倒叙太挤了。考虑把雨夜那场拆成两段，中间插一段白天的空镜。',
      ),
      mk(
        '身份证到期前换证预约',
        'p6',
        'backlog',
        addDays(12),
        '要拍照、带旧证、提前在政务平台约号。\n窗口只有工作日，挑一个下午。',
      ),
      mk(
        '换床单 + 买洗衣液',
        'p7',
        'backlog',
        addDays(6),
        '',
      ),
      mk(
        '连线结构树列表（Scratch 积木式）',
        'p3',
        'backlog',
        addDays(9),
        '要能一眼看出结构，而不是在乱线里找线。先做只读版，能点选节点跳转就行。',
      ),
      mk(
        '线性代数：把特征值那节重新过一遍',
        'p4',
        'stalled',
        addDays(-12),
        '停了两周。不是看不懂，是不想承认之前囫囵吞过去了。\n先放着，别催。',
      ),
      mk(
        '父亲那段对话暂时写不动',
        'p1',
        'stalled',
        addDays(-9),
        '写到一半卡住。不是没想法，是不敢往下写。',
      ),
      mk(
        '额度规则写进 README（2520 / 360 / 15）',
        'p2',
        'done',
        addDays(-6),
        '七天 2520，每天上限 360，每小时恢复 15。写完贴在 README 顶部。',
      ),
      mk(
        '退订两个不用的订阅服务',
        null,
        'backlog',
        null,
        '一个是去年试用转正扣费的，先查扣款记录再退。',
      ),
      mk(
        '想一个更贴「夜」的软件名字',
        null,
        'active',
        t,
        '夜案 / 灯下 / 更漏 / 夜航。\n夜案最好，案是案头，也是案子。',
      ),
      mk(
        '旧稿：关于「塔」的三个开头',
        'p1',
        'archived',
        null,
        '三个开头都写崩了，留着当碎片，不再改了。',
      ),
    ],
    materials: [
      {
        id: uid(),
        text: '待办不要超过一屏。超了就说明该归档，而不是该加班。',
        createdAt: t,
      },
      {
        id: uid(),
        text: '「他绕了三圈才承认自己在找入口。」——这句留着，也许给第四章。',
        from: 'p1',
        createdAt: t,
      },
      {
        id: uid(),
        text: '续费类的到期日直接写进标题，比日历提醒可靠。',
        createdAt: t,
      },
    ],
  }
}

const KEY = 'nightdesk.v1'

export const load = (): DB => {
  try {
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
