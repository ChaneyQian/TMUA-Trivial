// 外层（选区 deck + 配置面板）的中英双语字典。
//
// 只覆盖 setup 相：卡面、面板字段、按钮、提示与错误信息。
// 考试运行时 / 成绩页 / 工牌 / 宠物一律保持中文原文，不进这张表——
// CBT chrome 本来就是英文，中文辅助提示按原样留着。
//
// 结构上 zh 是「模板」：en 声明成 Strings 类型，键少一个或多一个都编译不过，
// 所以两边永远对齐，不需要靠测试兜底（测试仍留一条，防运行期数据被改坏）。

export type Lang = 'zh' | 'en';

// 存储键的登记处是 lib/storage.ts；这里原样转出，调用方不必跟着改 import
export { LANG_KEY } from './storage.ts';
export const DEFAULT_LANG: Lang = 'zh';

const zh = {
  // 切换按钮显示的是「切过去之后的语言」，不是当前语言
  langToggle: { label: 'EN', aria: '切换到英文', title: '中 / EN' },
  // 光效开关：标签只说它是什么，开 / 关由 aria-pressed 表达（标签再念一遍状态会重复）；悬停提示说明什么时候该关
  fxToggle: { aria: '光效', title: '卡顿时可以关掉' },
  // 配色圆钮（大厅右上角，光效钮左边）：标签也是弹层与单选组的名字；三项按 lib/theme 的 THEMES 顺序
  themeToggle: {
    aria: '配色',
    title: '配色：浅色 / 深色 / 护眼',
    options: { light: '浅色', dark: '深色', sepia: '护眼' },
  },

  zone: {
    title: { classic: '经典题库', grill: '复烤区', trivial: '9.0 Trivial', board: '标化题库', sealed: '密卷' },
    // grill 的副文由 ExamApp 按绑定题 / 错题数覆盖，这里是兜底的定位说明
    sub: {
      classic: 'TMUA · MAT · SMC · ECAA',
      grill: '错题与弱项复盘',
      trivial: '扩展题库',
      // 副文先把定位说破：它是看板不是考场，进去只看题不作答
      board: '分类看板 · 即将开放',
      // 窗口外由 ExamApp 换成 sealed.subNotYet / sealed.subEnded
      sealed: 'MAT / TMUA 2024–2025 · 限时开放',
    },
  },

  deck: {
    headSub: 'TMUA 公益 · 五个功能区，选一张卡开始',
    groupAria: '功能区选择',
    keys: '← → 切换功能区 · Enter 展开 · 也可左右滑动',
    chargeLabel: (value: number, max: number) => `充能 ${value} / ${max}`,
    chargeAria: '9.0 Trivial 解锁进度',
    quickAria: (summary: string) => `用当前配置快速开始：${summary}`,
    openAria: (no: string, title: string) => `${no} ${title}，展开配置`,
    frontAria: (no: string, title: string) => `${no} ${title}，转到前位`,
    // 锁定的 9.0 卡展开的是 7.5+ Diagnostic 的介绍页，不是直接开考——读屏念的要是它真会做的事
    diagnosticAria: (no: string, title: string) => `${no} ${title}，查看 7.5+ Diagnostic 说明`,
    diagnosticEntry: '7.5+ Diagnostic ›',
    // 锁着的密卷展开的是密码面板
    passwordAria: (no: string, title: string) => `${no} ${title}，输入密码`,
  },

  specimen: {
    classicProgress: (done: number, total: number) => `已练 ${done} / ${total}`,
    grillStandby: '炉火待命',
    grillWarm: '余温待烤',
    grillTempered: '正在淬火',
    grillHot: '高热待复烤',
    grillCount: (n: number) => `${n} 题待烤`,
    trivialDiagReady: (left: number) => `7.5+ 诊断 · 剩 ${left} 次`,
    trivialDiagDone: '7.5+ 诊断已用尽',
    trivialUnlocked: (done: number, total: number) => `已解锁 · 已刷 ${done} / ${total}`,
    boardCallNo: '编目 04 · 分类索引',
    boardDesc: '按专题与年份只读浏览',
    sealedTag: '档案 05 · 限时密卷',
    sealedOpen: '开放中 · 凭密启封',
    sealedUnlocked: (done: number, total: number) => `已启封 · 已刷 ${done} / ${total}`,
    sealedBefore: '即将启封',
    sealedEnded: '2024–2025 封存档案',
  },

  cardBadge: {
    questions: (n: number) => `${n} 题`,
    expanded: (n: number) => `🔥 ${n} 题`,
    charging: '🔒 充能中',
    // P1 的体例原样取回（P3「三区全开」时删过一次）：还没上内容的卡报这一句，
    // 与「🔒 充能中」刻意不同——那是锁着等你充能，这是压根还没开门
    comingSoon: '即将开放',
    // 05 密卷：窗口内还没输密码 / 本期已封存（开始前用上面的 comingSoon）。
    // 「已封存」与卡面那枚朱红「封」字印章是一套（用户 2026-10-31：「密卷改成封 图标（期待明年再见）」）
    password: '🔒 需密码',
    ended: '已封存',
  },

  block: {
    comingSoon: (title: string) => `${title}即将开放`,
  },

  // 05 密卷（P10，2026-10-08）：锁定态展开后的密码面板、窗口外的卡面与提示行、配置面板的范围说明。
  // 只写给用户看的话：这道门是什么性质，只写在 lib/sealed.ts 的注释里（Design §16 的先例）
  sealed: {
    lead: (month: number, day: number) => `输入密码进入。本期开放至 ${month} 月 ${day} 日。`,
    passwordLabel: '密码',
    submit: '进入',
    wrong: '密码不对',
    cooldown: (seconds: number) => `输错次数太多，${seconds} 秒后再试`,
    // crypto.subtle 只在 https / localhost 下有：拿不到时给的兜底
    unsupported: '当前浏览器无法验证密码，请通过 https 链接打开本站再试。',
    subNotYet: 'MAT / TMUA 2024–2025 · 即将开放',
    // 本期结束后：「封存」+「期待明年再见」两层意思都要在（副文、提示行、读屏三处同一口径）
    subEnded: '本期已封存 · 期待明年再见',
    // 窗口外点卡 / 点页签时提示行里的那句，也是前牌命中层念的
    blockNotYet: '密卷即将开放',
    blockEnded: '密卷本期已封存，期待明年再见',
    // 卡面「封」字印章是纯装饰（aria-hidden），读屏听到的是这句：转到前位时随卡名播报，后位时挂在命中层上
    stampLabel: '已封存，期待明年再见',
    // 配置面板题库行下的范围说明：同一批题在 9.0 Trivial 里也有，按钮上只有题数看不出来
    scopeNote: '此区只收 MAT 与 TMUA 2024–2025 的题，限时开放。',
  },

  setup: {
    back: '‹ 选区',
    sub: 'TMUA 公益 · 练习进度解锁扩展题库 · 全量真题 Mock',
    mixed: '混合',
    fieldBank: '题库',
    // 按题库自己的知识点标签认逻辑题。三档只收窄抽题池，题数档位跟着缩
    logicReasoning: '逻辑推理题',
    logicAll: '全部',
    logicOnly: '仅逻辑题',
    logicExclude: '排除',
    // 互斥后 9.0 的同名库是另一批题，按钮上只有题数看不出来，范围得说破
    trivialScopeNote: '此区只收扩展卷（Mock 与回忆题），与经典题库不重复。',
    fieldMode: '模式',
    fieldPick: '抽题范围',
    fieldCount: (n: number) => `题目数量(题库可用 ${n} 题)`,
    // 题数那行的自定义输入框：不在 5 / 10 / 20 的单选组里，读屏得有自己的名字
    countCustom: '自定义题数',
    fieldMinutes: '限时(分钟)',
    questions: (n: number) => `${n} 题`,
    practice: '练习',
    practiceLabel: '练习(默认)',
    practiceHint: '选完 Enter 即时批改',
    mockShort: 'Mock 限时',
    mockLabel: 'Mock(限时)',
    mockHint: '倒计时,交卷统一批改',
    pickRandom: '纯随机',
    pickRandomHint: '全部题目',
    pickWrongNew: '新题 + 错题',
    pickWrongNewHint: '排除最近做对',
    pickNewOnly: '仅新题',
    pickNewOnlyHint: '排除全部已做',
    picking: '抽题中…',
    bankLoading: '题库加载中…',
    start: '开始 Test',
    quickStart: '⚡ 快速开始',
    quickSummary: (db: string, mode: string, count: number) => `${db} · ${mode} · ${count} 题`,
    emptyBank: '该题库没有可用题目。',
    emptyBankLogicHint: (n: number) => `「逻辑推理题」切回「全部」可再抽到 ${n} 道。`,
    keyboard: '键盘：A–L / 1–9 选项 · Enter 批改或下一题 · ←→ 切题 · Shift+F 旗标',
  },

  notice: {
    pill: '公告',
    pillAria: '展开公告',
    regionAria: '站点公告',
    title: 'Notice',
    collapse: '收起',
    headline: '9.0 Trivial 已开放',
    itemMat: 'MAT 2024–2025 回忆题 MCQ',
    itemTmuaCn: 'TMUA CN 2024–2025 回忆题',
    // 主观提示就老实说是主观的，不假装官方定级
    note: '主观上个人认为适合 7.5–9.0 选手的 Mock 卷内容。',
  },

  // 大厅片头（components/intro）：对话框的读屏名、右上角的跳过、卡组底下提示行末尾的重播入口
  intro: {
    aria: '片头教程',
    desc: '15 秒的无声功能介绍：四张功能区卡片、模拟机考答题、7.5+ Diagnostic 通过后解锁 9.0 Trivial。按 Esc 或「跳过」可随时离开。',
    skip: '跳过',
    watch: '看片头',
  },

  records: {
    field: '做题记录（可选）',
    seen: '已做',
    wrongNow: '当前错题',
    attempts: '次作答',
    importBtn: '导入 XLSX',
    exportBtn: '导出 XLSX',
    clearBtn: '清空',
    exported: (n: number) => `已导出 ${n} 道题的记录`,
    imported: (n: number) => `已导入 ${n} 道题的记录`,
    exportFailed: '导出失败',
    importFailed: '导入失败',
    importConfirm: '导入会替换当前做题记录，是否继续？',
    clearConfirm: '确定清空全部做题和错题记录？',
    clearKeepsUnlock: '9.0 解锁与 Grill 绑定不受影响。',
    cleared: '记录已清空',
    indexNotReady: '题库索引尚未加载完成',
    sessionSaved: '本场已计入统计',
    sessionSavedExported: '本场已计入统计并导出',
    sessionSkipped: '本场未计入统计',
    // 导入会把 s（场次历史）清空，而进度面板正是靠它画趋势的——必须先说清楚
    importConfirmSessions: '注意：场次历史不随记录文件迁移，导入后趋势图会清空。',
  },

  progress: {
    title: '练习进度',
    open: '查看进度',
    back: '‹ 返回',
    strip: (seen: number, wrongNow: number) =>
      `已做 ${seen} 题 · ${wrongNow} 道当前错题 · 查看进度 ›`,
    stripEmpty: '还没有做题记录 · 查看进度 ›',

    tileSeen: '已做题目',
    tileAccuracy: '总体正确率',
    tileWrong: '当前错题',
    tileSessions: '场次记录',
    // 口径写死：只统计做过的题，没做过的不算分母
    accuracyNote: '正确率口径：已作答题目的累计正确率',

    sessionsTitle: '最近场次',
    sessionsSub: (shown: number, total: number) => `最近 ${shown} 场 / 共 ${total} 场`,
    sessionsEmpty: '还没有场次记录 —— 完成一次 Test，这里就会出现趋势。',
    sessionsAria: '最近场次的正确率趋势',
    legendAccuracy: '正确率',
    legendPace: '每题用时',
    sessionDetail: (date: string, db: string, mode: string, right: number, n: number, clock: string) =>
      `${date} · ${db} · ${mode} · ${right}/${n} · ${clock}`,
    sessionPick: '点击图中任意一场查看详情',

    // 卷面进度墙。一套卷一个小方格，颜色深浅＝这套卷做过的比例
    papersTitle: '卷面进度',
    // 口径行：分子分母各是什么，一句说清，别让人对着颜色猜
    papersNote: '已做过的题数 / 卷内可判分题数',
    paperCell: (label: string, done: number, total: number) =>
      `${label} · 已做 ${done} / ${total} 题`,

    // 做题日历（P12）。一列一周、一行一个星期几（周一在上）、一格一天
    calendarTitle: '做题日历',
    calendarStreak: (current: number, longest: number) =>
      `当前连续 ${current} 天 · 最长 ${longest} 天`,
    // 连续天数由旁边那行可见文字（calendarStreak）负责，这里不重复一遍
    calendarAria: (weeks: number, days: number) => `近 ${weeks} 周练了 ${days} 天`,
    calendarAriaEmpty: (weeks: number) => `近 ${weeks} 周还没有练习记录`,
    calendarDay: (date: string, sessions: number, questions: number) =>
      `${date} · ${sessions} 场 · ${questions} 题`,
    calendarDayNone: (date: string) => `${date} · 没练`,
    calendarMonth: (month: number) => `${month} 月`,
    calendarLegendLow: '少',
    calendarLegendHigh: '多',
    // 窗口在窄屏上只有 14 周，文案不说「这半年」，免得和实际画出来的周数对不上
    calendarEmpty: '这阵子还没有练习记录 —— 练一场，今天这格就会亮起来。',
    calendarStart: '去练一场 ›',
  },

  grill: {
    title: '复烤区',
    // 定位从「诊断绑定集」扩成「错题与弱项的复盘区」，一句话说全三块
    lead: '把做过的题重新烤一遍：Diagnostic 里考过的题、最常做错的题、按知识点看的复盘，都在这里。',
    emptySub: '错题与诊断题都会进来',
    sub: (bound: number, wrong: number) => `${bound} 道绑定 · ${wrong} 道错题`,
    // 三块全空时的整卡空态。原来那句「完成一次 Diagnostic 后，这里会出现你的题」
    // 只讲了三分之一——现在普通练习做错的题同样会自己走进来，不说就是漏了半条路
    emptyTitle: '还没有可复盘的东西',
    emptyHint:
      '做几场练习，做错的题会自动出现在这里；考一次 Diagnostic，考过的那 10 道题也会绑进来。',
    goDiagnostic: '去看 Diagnostic',
    boundTitle: '诊断绑定题',
    boundEmpty: '还没考过 Diagnostic —— 考完之后，那 10 道题会绑到这里，答案和解析一起放出来。',
    bound: (n: number) => `已绑定 ${n} 道题`,
    dangling: (n: number) => `其中 ${n} 道已随题库更新移除，不计入可用`,
    fieldCount: (n: number) => `题目数量（可用 ${n} 题）`,
    countAll: '全部',
    start: '开始复烤',
    empty: '当前策略下没有可练的题，换个策略试试。',

    // 上一场从复烤区开出去的成绩回执。三块各有各的说法——都写「上一场：N 题 · 对 M」
    // 的话，用户点了三个不同的按钮却收到同一句话，回执就退化成噪音
    receiptGrill: (n: number, right: number) => `上一场：复烤 ${n} 题 · 对 ${right}`,
    receiptRetry: (n: number, right: number) => `上一场：重练错题 ${n} 题 · 对 ${right}`,
    receiptTopic: (n: number, right: number) => `上一场：知识点复盘 ${n} 题 · 对 ${right}`,

    missedTitle: '最常做错',
    missedRetry: '重练这些',
    missedEmpty: '还没有错题记录 —— 这里会列出最该回头看的题。',
    missedRow: (wrong: number, attempts: number) => `错 ${wrong} 次 · 共 ${attempts} 次作答`,
    missedFallback: (qid: number) => `题目 ${qid}`,
    missedLoading: '正在读取题目信息…',

    // 「复盘」不是「弱项」：榜上列的是全部够格的知识点，全对的人也会看到
    // 自己 100% 的行——那不是弱项，叫弱项就是标题在撒谎。弱的排前面这个
    // 排序本身写进口径行
    weakTitle: '知识点复盘',
    // 和进度面板的统计块同一个口径、同一种措辞，两处不一致会被当成两种算法
    weakNote: '已作答题目的累计正确率 · 弱的排前面',
    weakRow: (questions: number, accuracy: string) => `做过 ${questions} 题 · 正确率 ${accuracy}`,
    weakPractice: '练这类题',
    weakPracticeAria: (topic: string) => `练 ${topic} 这类题`,
    // 知识点名一律用题库里的英文规范名，中文界面也不翻（用户裁定，2026-08-15）：
    // 学生对着的是英文原卷，Number Theory / Sequences and Series 这些词本身就是
    // 考试语境的一部分，硬翻成中文反而和题面对不上。保留这一层映射是为了
    // 两本字典同形，将来要改口径只动这一处
    topicName: (name: string) => name,
    // 样本太小时不给结论。空态兼管两种情况：一道没做过，和做了但每类都不够
    weakEmpty: (min: number) =>
      `还看不出弱项 —— 一个知识点做满 ${min} 题，这里才会下结论。多练一些再回来看。`,
    weakThin: (n: number, min: number) => `另有 ${n} 个知识点做的题不到 ${min} 道，暂时不下结论。`,
    // 打标覆盖极不均（MAT 5% / ECAA 9%），不说清楚就等于拿一小撮题冒充全貌。
    // banks 只点名整库覆盖确实不过半的库；名单可能为空——用户漏的题全落在
    // 已经整理过大半的库里时，还硬点名就是冤枉人
    weakCoverage: (analysed: number, attempted: number, banks: string) =>
      banks
        ? `这里只算整理过知识点的题：你做过的 ${attempted} 道里有 ${analysed} 道。其余的落在知识点还没整理完的库（${banks}），暂时进不来。`
        : `这里只算整理过知识点的题：你做过的 ${attempted} 道里有 ${analysed} 道，其余的还没整理进知识点。`,
  },

  // 7.5+ Diagnostic（2026-09-28 起取代 GMAT 诊断）。规则一条一句大白话；
  // 数字全从 lib/diagnostic 的常量传进来，改规则不必改文案
  diagnostic: {
    title: '7.5+ Diagnostic',
    tabLabel: 'Diagnostic',
    scopeTitle: '题目来源',
    scopeBody: (poolCount: number) =>
      '卷一固定为 10 道精选 7.5+ 题。' +
      `卷二和加练共用题池${poolCount ? `（${poolCount} 题）` : ''}，题目来自已复核的 SMT 和 Add Prac Compendium 的 6 个专题。` +
      '除卷一保留题外，题集中的真题仍可在原练习区练习。',
    startPool: (n: number) => `开始限时加练（${n} 题）`,
    poolHint: (poolCount: number) => `从 ${poolCount} 道题中优先抽取尚未加入 Grill 的题。加练不占用正式考试机会。`,
    unlockedNote: '9.0 Trivial 已解锁，可随时加练。',
    lead: (n: number) => `一场 ${n} 道题的限时小测，题目都不简单。通过就解锁 9.0 Trivial。`,
    rulesTitle: '怎么考',
    rulePaper: (n: number) => `一卷，一共 ${n} 道题。`,
    ruleTime: (minutes: number) => `每题 ${minutes} 分钟。提前答完，剩下的时间顺延给下一题。`,
    ruleOneWay: '时间到了会自动进入下一题。答过的题不能回头改。',
    ruleNoFeedback: '全程不告诉你对错。',
    // PASS / FAIL 与结果页的大字对上：考完看到的就是这两个词
    rulePass: (mark: number, total: number) =>
      `答对 ${mark} 题就通过（共 ${total} 题）。考完只显示通过（PASS）或未通过（FAIL）。`,
    ruleChances: (n: number) =>
      `正式考试有 ${n} 次机会，每次的题都不一样。交卷才算用掉一次，中途放弃或刷新不算。`,
    ruleUnlock: '通过就解锁 9.0 Trivial。它和做满 365 题是并列的两条路，走通一条就行。',
    start: '开始 7.5+ Diagnostic',
    starting: '准备中…',
    chance: (nth: number, total: number) => `第 ${nth} / ${total} 次机会`,
    exhausted: '两次机会都用完了',
    exhaustedHint: '不过 9.0 Trivial 还有另一条路：继续练习，做满 365 题同样解锁。',
    // 第二次机会要考的卷二还没出齐：不能开始，但机会不扣，原因要说清楚
    pendingTitle: '卷二还在准备中',
    pendingHint:
      '第二次机会用的是另一套新题，这套题还没出齐，所以现在还不能开始。你的第二次机会先留着，不会被扣掉；题出齐了回来就能考。',
    // 考过旧 GMAT 诊断的人读到的一句：新考试的机会从头算
    legacyNote: (n: number) =>
      `旧版 Diagnostic 已经下线，换成了这场 7.5+ Diagnostic。以前考过的次数不算，你有完整的 ${n} 次机会。`,
    passedNote: '你已经通过了 7.5+ Diagnostic。',
    unavailable: '诊断题库尚未就绪',
    orPractice: '也可以继续练习，做满 365 题同样解锁',
    grillBound: (n: number) => `${n} 道题已绑定`,
    paper: (n: number) => (n > 0 ? `Paper ${n}` : '题池加练'),
    abandon: '放弃',
    abandonConfirm: '放弃本次诊断？本次不计入尝试次数。',
    abandonNote: '倒计时不会暂停。',
    abandonNo: '继续作答',
  },

  errors: {
    indexLoad: '题库索引加载失败',
    indexLoadHttp: (status: number) => `题库索引加载失败（HTTP ${status}）`,
    questionLoadHttp: (qid: number, status: number) => `第 ${qid} 题加载失败（HTTP ${status}）`,
    emptyBank: '该题库没有可用题目',
    emptySelection: '当前抽题范围内没有可用题目',
    pickFailed: '抽题失败',
    // 记录文件（XLSX）导入校验。线格式固定英文，这里只是给用户看的说明文字
    fileTooLarge: '记录文件过大，最大支持 5 MB',
    unreadable: '无法读取 Excel，请选择本站导出的 .xlsx 记录文件',
    missingSheet: (sheet: string) => `这不是有效的 MCQ Test 记录文件：缺少“${sheet}”工作表`,
    headerMismatch: 'MCQ Test 记录文件格式错误：表头不匹配',
    notInteger: (field: string) => `记录文件格式错误：${field} 不是有效整数`,
    badTime: '记录文件格式错误：最后作答时间无效',
    badQid: (line: number) => `记录文件格式错误：第 ${line} 行 QID 无效`,
    unknownQid: (qid: number) => `记录文件包含无效 QID ${qid}：该题不在当前题库`,
    duplicateQid: (qid: number) => `记录文件格式错误：QID ${qid} 重复`,
    badResult: (line: number, correct: string, wrong: string) =>
      `记录文件格式错误：第 ${line} 行最近结果只能是 ${correct} 或 ${wrong}`,
    wrongExceedsAttempts: (line: number) =>
      `记录文件格式错误：第 ${line} 行错误次数不能超过作答次数`,
    fieldQid: (line: number) => `第 ${line} 行 QID`,
    fieldWrong: (line: number) => `第 ${line} 行错误次数`,
    fieldAttempts: (line: number) => `第 ${line} 行作答次数`,
  },
};

/** 字典形状由中文这份定义；en 少写或多写一个键都会编译失败 */
export type Strings = typeof zh;

/** 英文日期里的月份名（密卷面板的「开放至 31 October」） */
const EN_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const en: Strings = {
  langToggle: { label: '中', aria: 'Switch to Chinese', title: '中 / EN' },
  fxToggle: { aria: 'Visual effects', title: 'Turn off if things feel laggy' },
  themeToggle: {
    aria: 'Color scheme',
    title: 'Color scheme: Light / Dark / Sepia',
    options: { light: 'Light', dark: 'Dark', sepia: 'Sepia' },
  },

  zone: {
    title: {
      classic: 'Classic Library',
      grill: 'Grill',
      trivial: '9.0 Trivial',
      board: 'Standard Bank',
      sealed: 'Sealed Papers',
    },
    sub: {
      classic: 'TMUA · MAT · SMC · ECAA',
      grill: 'Wrong answers & weak spots',
      trivial: 'Extended Library',
      board: 'Browse-only board · Coming soon',
      sealed: 'MAT / TMUA 2024–2025 · limited time',
    },
  },

  deck: {
    headSub: 'Free for TMUA · Five zones — pick a card to begin',
    groupAria: 'Zone selection',
    keys: '← → switch zone · Enter to open · or swipe sideways',
    chargeLabel: (value: number, max: number) => `Charging ${value} / ${max}`,
    chargeAria: '9.0 Trivial unlock progress',
    quickAria: (summary: string) => `Quick start with the current setup: ${summary}`,
    openAria: (no: string, title: string) => `${no} ${title}, open settings`,
    frontAria: (no: string, title: string) => `${no} ${title}, bring to front`,
    diagnosticAria: (no: string, title: string) => `${no} ${title}, view the 7.5+ Diagnostic`,
    diagnosticEntry: '7.5+ Diagnostic ›',
    passwordAria: (no: string, title: string) => `${no} ${title}, enter the password`,
  },

  specimen: {
    classicProgress: (done: number, total: number) => `Solved ${done} / ${total}`,
    grillStandby: 'Cooled · Clear',
    grillWarm: 'Warm queue',
    grillTempered: 'Tempered',
    grillHot: 'High heat',
    grillCount: (n: number) => `${n} queued`,
    trivialDiagReady: (left: number) => `7.5+ Diag · ${left} left`,
    trivialDiagDone: '7.5+ Diag used',
    trivialUnlocked: (done: number, total: number) => `Unlocked · ${done} / ${total}`,
    boardCallNo: 'CAT. 04 · INDEX',
    boardDesc: 'Read-only by topic & year',
    sealedTag: 'FILE 05 · SEALED',
    sealedOpen: 'Open · Key required',
    sealedUnlocked: (done: number, total: number) => `Unsealed · ${done} / ${total}`,
    sealedBefore: 'Opens soon',
    sealedEnded: '2024–2025 Archive',
  },

  cardBadge: {
    questions: (n: number) => `${n} Qs`,
    expanded: (n: number) => `🔥 ${n} Qs`,
    charging: '🔒 Charging',
    comingSoon: 'Coming Soon',
    password: '🔒 Password',
    ended: 'Sealed',
  },

  block: {
    comingSoon: (title: string) => `${title} is coming soon`,
  },

  sealed: {
    lead: (month: number, day: number) =>
      `Enter the password to open. This round is open until ${day} ${EN_MONTHS[month - 1] ?? month}.`,
    passwordLabel: 'Password',
    submit: 'Enter',
    wrong: 'Wrong password',
    cooldown: (seconds: number) => `Too many wrong tries — try again in ${seconds}s`,
    unsupported: 'This browser cannot check the password here. Open the site over https and try again.',
    subNotYet: 'MAT / TMUA 2024–2025 · opening soon',
    subEnded: 'Sealed for this year · See you next year',
    blockNotYet: 'Sealed Papers opens soon',
    blockEnded: 'The Sealed Papers are closed for this year — see you next year',
    stampLabel: 'Sealed for this year — see you next year',
    scopeNote: 'This zone holds only the 2024–2025 MAT and TMUA questions, open for a limited time.',
  },

  setup: {
    back: '‹ Zones',
    sub: 'Free for TMUA · Practise to unlock the extended library · Full past-paper mocks',
    mixed: 'Mixed',
    fieldBank: 'Question Bank',
    logicReasoning: 'Logic reasoning',
    logicAll: 'All',
    logicOnly: 'Only logic',
    logicExclude: 'Exclude',
    trivialScopeNote: 'This zone holds only the expanded papers (mocks and recalled questions) — nothing here overlaps the Classic library.',
    fieldMode: 'Mode',
    fieldPick: 'Question Selection',
    fieldCount: (n: number) => `Number of Questions (${n} available)`,
    countCustom: 'Custom number of questions',
    fieldMinutes: 'Time Limit (minutes)',
    questions: (n: number) => `${n} Qs`,
    practice: 'Practice',
    practiceLabel: 'Practice (default)',
    practiceHint: 'Select, then Enter to mark',
    mockShort: 'Mock (timed)',
    mockLabel: 'Mock (timed)',
    mockHint: 'Countdown, marked on submission',
    pickRandom: 'Random',
    pickRandomHint: 'All questions',
    pickWrongNew: 'New + Wrong',
    pickWrongNewHint: 'Excludes recent correct',
    pickNewOnly: 'New Only',
    pickNewOnlyHint: 'Excludes all attempted',
    picking: 'Selecting…',
    bankLoading: 'Loading question bank…',
    start: 'Start Test',
    quickStart: '⚡ Quick Start',
    quickSummary: (db: string, mode: string, count: number) => `${db} · ${mode} · ${count} Qs`,
    emptyBank: 'No questions available in this bank.',
    emptyBankLogicHint: (n: number) => `Switching Logic reasoning back to "All" adds ${n}.`,
    keyboard: 'Keyboard: A–L / 1–9 select · Enter mark or next · ←→ navigate · Shift+F flag',
  },

  notice: {
    pill: 'Notice',
    pillAria: 'Open the notice board',
    regionAria: 'Site notice',
    title: 'Notice',
    collapse: 'Dismiss',
    headline: '9.0 Trivial is now open',
    itemMat: 'MAT 2024–2025 recalled MCQs',
    itemTmuaCn: 'TMUA CN 2024–2025 recalled papers',
    note: 'Subjectively, the Mock content here suits 7.5–9.0 scorers — a personal take.',
  },

  intro: {
    aria: 'Intro tutorial',
    desc: 'A silent 15-second tour: the four zone cards, answering in the mock exam, and passing the 7.5+ Diagnostic to unlock 9.0 Trivial. Press Esc or Skip to leave at any time.',
    skip: 'Skip',
    watch: 'Watch intro',
  },

  records: {
    field: 'Practice Records (optional)',
    seen: 'attempted',
    wrongNow: 'wrong now',
    attempts: 'attempts',
    importBtn: 'Import XLSX',
    exportBtn: 'Export XLSX',
    clearBtn: 'Clear',
    exported: (n: number) => `Exported records for ${n} questions`,
    imported: (n: number) => `Imported records for ${n} questions`,
    exportFailed: 'Export failed',
    importFailed: 'Import failed',
    importConfirm: 'Importing will replace your current practice records. Continue?',
    clearConfirm: 'Clear all practice and wrong-answer records?',
    clearKeepsUnlock: 'Your 9.0 unlock and Grill bindings are kept.',
    cleared: 'Records cleared',
    indexNotReady: 'The question index has not finished loading',
    sessionSaved: 'This session has been recorded',
    sessionSavedExported: 'This session has been recorded and exported',
    sessionSkipped: 'This session was not recorded',
    importConfirmSessions:
      'Note: session history is not carried in the record file — importing clears the trend chart.',
  },

  progress: {
    title: 'Progress',
    open: 'View progress',
    back: '‹ Back',
    strip: (seen: number, wrongNow: number) =>
      `${seen} attempted · ${wrongNow} wrong now · View progress ›`,
    stripEmpty: 'No practice records yet · View progress ›',

    tileSeen: 'Questions seen',
    tileAccuracy: 'Lifetime accuracy',
    tileWrong: 'Currently wrong',
    tileSessions: 'Sessions logged',
    accuracyNote: 'Lifetime accuracy is measured on attempted questions only',

    sessionsTitle: 'Recent sessions',
    sessionsSub: (shown: number, total: number) => `Last ${shown} of ${total} sessions`,
    sessionsEmpty: 'No sessions yet — finish a test and your trend will appear here.',
    sessionsAria: 'Accuracy trend across recent sessions',
    legendAccuracy: 'Accuracy',
    legendPace: 'Time per question',
    sessionDetail: (date: string, db: string, mode: string, right: number, n: number, clock: string) =>
      `${date} · ${db} · ${mode} · ${right}/${n} · ${clock}`,
    sessionPick: 'Tap any session in the chart for details',

    papersTitle: 'Paper progress',
    papersNote: 'Questions attempted / gradeable questions in the paper',
    paperCell: (label: string, done: number, total: number) =>
      `${label} · ${done} of ${total} attempted`,

    calendarTitle: 'Practice calendar',
    calendarStreak: (current: number, longest: number) =>
      `${current}-day streak · longest ${longest}`,
    calendarAria: (weeks: number, days: number) =>
      `Practised on ${days} days in the last ${weeks} weeks`,
    calendarAriaEmpty: (weeks: number) => `No practice in the last ${weeks} weeks`,
    calendarDay: (date: string, sessions: number, questions: number) =>
      `${date} · ${sessions} ${sessions === 1 ? 'session' : 'sessions'} · ${questions} ${
        questions === 1 ? 'question' : 'questions'
      }`,
    calendarDayNone: (date: string) => `${date} · no practice`,
    calendarMonth: (month: number) =>
      ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][
        month - 1
      ] ?? '',
    calendarLegendLow: 'Less',
    calendarLegendHigh: 'More',
    calendarEmpty: 'Nothing on the calendar yet — sit one session and today lights up.',
    calendarStart: 'Practise now ›',
  },

  grill: {
    title: 'Grill',
    lead: 'A place to reheat what you have already done: the questions from your Diagnostic, the ones you get wrong most often, and a topic-by-topic review.',
    emptySub: 'Wrong answers and Diagnostic questions land here',
    sub: (bound: number, wrong: number) => `${bound} bound · ${wrong} wrong now`,
    emptyTitle: 'Nothing to review yet',
    emptyHint:
      'Practise a few sessions and anything you get wrong turns up here. Sit a Diagnostic and its 10 questions get bound in too.',
    goDiagnostic: 'See the Diagnostic',
    boundTitle: 'Diagnostic questions',
    boundEmpty:
      'No Diagnostic yet — once you sit one, its 10 questions land here, answers and solutions included.',
    bound: (n: number) => `${n} questions bound`,
    dangling: (n: number) => `${n} of them were dropped by a bank update and are not available`,
    fieldCount: (n: number) => `Number of Questions (${n} available)`,
    countAll: 'All',
    start: 'Start Grill',
    empty: 'Nothing to practise with this selection — try another one.',

    receiptGrill: (n: number, right: number) => `Last session: ${n} grilled · ${right} correct`,
    receiptRetry: (n: number, right: number) => `Last session: ${n} retried · ${right} correct`,
    receiptTopic: (n: number, right: number) =>
      `Last session: ${n} topic questions · ${right} correct`,

    missedTitle: 'Most missed',
    missedRetry: 'Retry these',
    missedEmpty: 'No wrong answers recorded yet — the questions worth revisiting will show up here.',
    missedRow: (wrong: number, attempts: number) =>
      `Missed ${wrong}× · ${attempts} attempt${attempts === 1 ? '' : 's'}`,
    missedFallback: (qid: number) => `Question ${qid}`,
    missedLoading: 'Loading question details…',

    weakTitle: 'Topic review',
    weakNote: 'Lifetime accuracy on attempted questions · weakest first',
    weakRow: (questions: number, accuracy: string) => `${questions} attempted · ${accuracy} correct`,
    weakPractice: 'Practise these',
    weakPracticeAria: (topic: string) => `Practise ${topic} questions`,
    // 英文界面直接用数据里的规范名，恒等映射只为和中文字典同形
    topicName: (name: string) => name,
    weakEmpty: (min: number) =>
      `Nothing to call weak yet — a topic needs ${min} attempted questions before this says anything. Come back after a bit more practice.`,
    weakThin: (n: number, min: number) =>
      `${n} other topic${n === 1 ? '' : 's'} ${n === 1 ? 'has' : 'have'} fewer than ${min} attempted questions, so ${n === 1 ? 'it is' : 'they are'} left out for now.`,
    // 括号里列库名而不是写成主语，一个库和好几个库用同一句话，不必凑单复数
    weakCoverage: (analysed: number, attempted: number, banks: string) =>
      banks
        ? `Only questions sorted by topic are counted here: ${analysed} of the ${attempted} you have attempted. The rest sit in banks that have not been sorted yet (${banks}), so they are left out.`
        : `Only questions sorted by topic are counted here: ${analysed} of the ${attempted} you have attempted. The rest have not been sorted yet.`,
  },

  diagnostic: {
    title: '7.5+ Diagnostic',
    tabLabel: 'Diagnostic',
    scopeTitle: 'Question sources',
    scopeBody: (poolCount: number) =>
      'Paper 1 has 10 fixed, hand-picked 7.5+ questions. ' +
      `Paper 2 and pool runs share a pool${poolCount ? ` of ${poolCount} questions` : ''} from verified SMT material and 6 Add Prac Compendium topics. ` +
      'Compendium past questions stay in regular practice except those reserved for Paper 1.',
    startPool: (n: number) => `Start a timed pool run (${n} questions)`,
    poolHint: (poolCount: number) =>
      `Of the ${poolCount} questions, those outside Grill come first. Pool runs don’t use up an attempt.`,
    unlockedNote: '9.0 Trivial is unlocked. You can practise anytime.',
    lead: (n: number) =>
      `A short timed test: ${n} questions, none of them easy. Pass it and 9.0 Trivial unlocks.`,
    rulesTitle: 'How it works',
    rulePaper: (n: number) => `One paper, ${n} questions.`,
    ruleTime: (minutes: number) =>
      `${minutes} minutes per question. Finish early and the time left carries over to the next one.`,
    ruleOneWay: 'When time runs out you move on automatically. You cannot go back to change an answer.',
    ruleNoFeedback: 'You are never told whether an answer was right.',
    rulePass: (mark: number, total: number) =>
      `Get ${mark} of the ${total} right to pass. At the end you only see PASS or FAIL.`,
    ruleChances: (n: number) =>
      `You get ${n} attempts at the formal test, each with different questions. Only a submitted paper uses one up — abandoning or refreshing midway does not.`,
    ruleUnlock:
      'Passing unlocks 9.0 Trivial. It is one of two routes, alongside answering 365 questions — either one is enough.',
    start: 'Start the 7.5+ Diagnostic',
    starting: 'Preparing…',
    chance: (nth: number, total: number) => `Attempt ${nth} of ${total}`,
    exhausted: 'You have used both attempts',
    exhaustedHint:
      'There is still the other route to 9.0 Trivial: keep practising and 365 questions unlocks it.',
    pendingTitle: 'Paper 2 is not ready yet',
    pendingHint:
      'Your second attempt uses a new set of questions, and that set is not finished yet, so it cannot start now. Your second attempt is saved and will not be used up — come back once the questions are ready.',
    legacyNote: (n: number) =>
      `The old Diagnostic has been retired and replaced by this 7.5+ Diagnostic. Earlier attempts do not count — you get the full ${n} attempts.`,
    passedNote: 'You have already passed the 7.5+ Diagnostic.',
    unavailable: 'The diagnostic bank is not ready yet',
    orPractice: 'You can also keep practising — 365 questions unlocks it too',
    grillBound: (n: number) => `${n} questions bound`,
    paper: (n: number) => (n > 0 ? `Paper ${n}` : 'Pool Run'),
    abandon: 'Abandon',
    abandonConfirm: 'Abandon this diagnostic? It will not count as an attempt.',
    abandonNote: 'The clock keeps running.',
    abandonNo: 'Keep going',
  },

  errors: {
    indexLoad: 'Could not load the question index',
    indexLoadHttp: (status: number) => `Could not load the question index (HTTP ${status})`,
    questionLoadHttp: (qid: number, status: number) =>
      `Could not load question ${qid} (HTTP ${status})`,
    emptyBank: 'No questions available in this bank',
    emptySelection: 'No questions available with the current selection',
    pickFailed: 'Could not select questions',
    fileTooLarge: 'The record file is too large (5 MB maximum)',
    unreadable: 'Could not read the workbook. Choose an .xlsx record file exported from this site.',
    missingSheet: (sheet: string) => `Not a valid MCQ Test record file: the ${sheet} sheet is missing`,
    headerMismatch: 'Invalid MCQ Test record file: the header row does not match',
    notInteger: (field: string) => `Invalid record file: ${field} is not a whole number`,
    badTime: 'Invalid record file: the last attempt time is not a valid date',
    badQid: (line: number) => `Invalid record file: the QID on row ${line} is not valid`,
    unknownQid: (qid: number) =>
      `The record file contains QID ${qid}, which is not in the current question bank`,
    duplicateQid: (qid: number) => `Invalid record file: QID ${qid} appears more than once`,
    badResult: (line: number, correct: string, wrong: string) =>
      `Invalid record file: the last result on row ${line} must be ${correct} or ${wrong}`,
    wrongExceedsAttempts: (line: number) =>
      `Invalid record file: the wrong count on row ${line} cannot exceed the attempt count`,
    fieldQid: (line: number) => `the QID on row ${line}`,
    fieldWrong: (line: number) => `the wrong count on row ${line}`,
    fieldAttempts: (line: number) => `the attempt count on row ${line}`,
  },
};

export const DICT: Record<Lang, Strings> = { zh, en };

export function isLang(value: unknown): value is Lang {
  return value === 'zh' || value === 'en';
}

/**
 * 非 React 代码（lib/exam.ts、lib/records.ts 抛错时）拿当前语言的出口。
 * Provider 每次语言变化都会把它同步过来；React 组件请用 useLang()，
 * 免得读到这个模块级变量却不会跟着重渲染。
 */
let activeLang: Lang = DEFAULT_LANG;

export function setActiveLang(lang: Lang): void {
  activeLang = lang;
}

export function getActiveLang(): Lang {
  return activeLang;
}

/** 当前语言的字典，给不在 React 树里的模块用 */
export function s(): Strings {
  return DICT[activeLang];
}
