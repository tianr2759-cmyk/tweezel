// SugarCube 2 / Twee 文本的保守词法扫描（纯函数，无外部依赖）。
// 保守原则：无法确定闭合的构造（未闭合的 <<、[[、引号、注释）一律视为普通文本，不做猜测。
// 文本 token 只覆盖连续的非空白普通字符；空白位置不产生 token。

const OP_WORDS = new Set(['is', 'isnot', 'gte', 'lte', 'gt', 'lt', 'eq', 'neq', 'and', 'or', 'not', 'to'])
const WS_RE = /\s/

const isLetterCc = (cc) => (cc >= 65 && cc <= 90) || (cc >= 97 && cc <= 122)
const isDigitCc = (cc) => cc >= 48 && cc <= 57
const isWordCc = (cc) => isLetterCc(cc) || isDigitCc(cc) || cc === 95

// 读取 $name / _name 的结束位置，不是合法变量返回 -1。
// 下划线紧跟标识符字符时属于单词本身（如 snake_case），不视为临时变量。
function readVarEnd(text, i, end) {
  const sigil = text.charCodeAt(i)
  if (sigil !== 36 && sigil !== 95) return -1
  if (sigil === 95 && i > 0 && isWordCc(text.charCodeAt(i - 1))) return -1
  const start = i + 1
  if (start >= end) return -1
  const first = text.charCodeAt(start)
  if (!isLetterCc(first) && first !== 95) return -1
  let j = start + 1
  while (j < end && isWordCc(text.charCodeAt(j))) j++
  return j
}

// 读取宏名（字母或下划线开头），返回结束位置
function readIdent(text, start, end) {
  if (start >= end) return -1
  const first = text.charCodeAt(start)
  if (!isLetterCc(first) && first !== 95) return -1
  let j = start + 1
  while (j < end && isWordCc(text.charCodeAt(j))) j++
  return j
}

// 读取 HTML 标签名（字母开头，可含数字与连字符）
function readTagName(text, start, end) {
  if (start >= end || !isLetterCc(text.charCodeAt(start))) return -1
  let j = start + 1
  while (j < end) {
    const c = text.charCodeAt(j)
    if (isLetterCc(c) || isDigitCc(c) || c === 45) j++
    else break
  }
  return j
}

export function tokenize(text) {
  const tokens = []
  if (typeof text !== 'string' || text.length === 0) return tokens
  const len = text.length
  let i = 0
  let textFrom = -1

  // 行尾缓存：宏、字符串、HTML 标签不得跨行；只向前扫描换行符，均摊 O(n)
  let lineEnd = -1
  const lineEndAt = (pos) => {
    if (lineEnd < pos) {
      let e = pos
      while (e < len) {
        const c = text.charCodeAt(e)
        if (c === 10 || c === 13) break
        e++
      }
      lineEnd = e
    }
    return lineEnd
  }

  // 最近闭合符缓存：查询起点随 i 单调递增，避免反复向后扫描导致二次复杂度
  const makeNext = (needle) => {
    let cache = -2
    return (pos) => {
      if (cache === -1 || cache >= pos) return cache
      cache = text.indexOf(needle, pos)
      return cache
    }
  }
  const nextMacroClose = makeNext('>>')
  const nextBlockClose = makeNext('*/')
  const nextHtmlClose = makeNext('-->')
  const nextLinkClose = makeNext(']]')
  const nextGt = makeNext('>')

  const flushText = (end) => {
    if (textFrom !== -1) {
      tokens.push({ type: 'text', from: textFrom, to: end })
      textFrom = -1
    }
  }
  const emit = (type, from, to, name) => {
    flushText(from)
    if (name === undefined) tokens.push({ type, from, to })
    else tokens.push({ type, from, to, name })
  }
  // 把当前位置的 n 个字符并入普通文本，相邻字符合并为一个 text token
  const plain = (n) => {
    if (textFrom === -1) textFrom = i
    i += n
  }

  while (i < len) {
    const cc = text.charCodeAt(i)
    // 空白不是 token，并结束当前文本段
    if (cc === 32 || (cc >= 9 && cc <= 13) || (cc > 127 && WS_RE.test(text[i]))) {
      flushText(i)
      i++
      continue
    }
    const ch = text[i]

    if (ch === '/') {
      const next = text.charCodeAt(i + 1)
      if (next === 42) {
        // /* ... */ 块注释（允许跨行）
        const close = nextBlockClose(i + 2)
        if (close !== -1) {
          emit('comment', i, close + 2)
          i = close + 2
        } else plain(2)
      } else if (next === 47) {
        // // 行注释到行尾
        const end = lineEndAt(i)
        emit('comment', i, end)
        i = end
      } else plain(1)
      continue
    }

    if (ch === '<') {
      if (text.startsWith('<!--', i)) {
        const close = nextHtmlClose(i + 4)
        if (close !== -1) {
          emit('comment', i, close + 3)
          i = close + 3
        } else plain(4)
        continue
      }
      if (text.charCodeAt(i + 1) === 60) {
        // 宏标签必须同一行内有 >>；闭合标签固定为 <</name>>
        const close = nextMacroClose(i + 2)
        if (close !== -1 && close < lineEndAt(i)) {
          if (text.charCodeAt(i + 2) === 47) {
            const nameEnd = readIdent(text, i + 3, len)
            if (nameEnd === close) {
              emit('macroClose', i, close + 2, text.slice(i + 3, nameEnd))
              i = close + 2
              continue
            }
          } else {
            const nameEnd = readIdent(text, i + 2, len)
            if (nameEnd !== -1) {
              emit('macro', i, close + 2, text.slice(i + 2, nameEnd))
              i = close + 2
              continue
            }
          }
        }
        plain(2)
        continue
      }
      // HTML 标签 <tag ...> / </tag>，必须在同一行内闭合
      let nameStart = i + 1
      if (text.charCodeAt(nameStart) === 47) nameStart++
      if (readTagName(text, nameStart, len) !== -1) {
        const close = nextGt(i + 2)
        if (close !== -1 && close < lineEndAt(i)) {
          emit('html', i, close + 1)
          i = close + 1
          continue
        }
      }
      plain(1)
      continue
    }

    if (ch === '"' || ch === "'") {
      const close = text.indexOf(ch, i + 1)
      if (close !== -1 && close < lineEndAt(i)) {
        emit('string', i, close + 1)
        i = close + 1
      } else plain(1)
      continue
    }

    if (ch === '[' && text.charCodeAt(i + 1) === 91) {
      // 链接内部不允许嵌套 [[；未闭合或遇到嵌套时前一个 [[ 视为普通文本
      const close = nextLinkClose(i + 2)
      if (close !== -1) {
        const nested = text.indexOf('[[', i + 2)
        if (nested === -1 || nested > close) {
          emit('link', i, close + 2)
          i = close + 2
          continue
        }
      }
      plain(2)
      continue
    }

    if (ch === '$' || ch === '_') {
      const end = readVarEnd(text, i, len)
      if (end !== -1) {
        emit(ch === '$' ? 'variable' : 'temp', i, end)
        i = end
      } else plain(1)
      continue
    }

    if (isDigitCc(cc)) {
      // 数字需独立成词：前后不能紧邻标识符字符，前面也不能是点号（避免切开 v1.5）
      let j = i + 1
      while (j < len && isDigitCc(text.charCodeAt(j))) j++
      if (text.charCodeAt(j) === 46 && isDigitCc(text.charCodeAt(j + 1))) {
        j += 2
        while (j < len && isDigitCc(text.charCodeAt(j))) j++
      }
      const prevCc = i > 0 ? text.charCodeAt(i - 1) : 0
      const nextCc = j < len ? text.charCodeAt(j) : 0
      const prevOk = !isWordCc(prevCc) && prevCc !== 46
      const nextOk = !isWordCc(nextCc) && !(nextCc === 46 && isDigitCc(text.charCodeAt(j + 1)))
      if (prevOk && nextOk) {
        emit('number', i, j)
        i = j
      } else plain(1)
      continue
    }

    if (isLetterCc(cc)) {
      // 关键词操作符必须独立成词
      if (i === 0 || !isWordCc(text.charCodeAt(i - 1))) {
        let j = i + 1
        while (j < len && isWordCc(text.charCodeAt(j))) j++
        if (j - i <= 5 && OP_WORDS.has(text.slice(i, j))) {
          emit('operator', i, j)
          i = j
          continue
        }
      }
      plain(1)
      continue
    }

    plain(1)
  }

  flushText(len)
  return tokens
}

export function findMacroBlocks(text) {
  const tokens = tokenize(text)
  // 按宏名分别维护未闭合的开始标签栈：闭合标签匹配最近的同名开始标签
  const openByName = new Map()
  const pairs = []
  for (const tok of tokens) {
    if (tok.type === 'macro') {
      let stack = openByName.get(tok.name)
      if (!stack) {
        stack = []
        openByName.set(tok.name, stack)
      }
      stack.push(tok)
    } else if (tok.type === 'macroClose') {
      const stack = openByName.get(tok.name)
      if (stack && stack.length > 0) {
        pairs.push({ name: tok.name, open: stack.pop(), close: tok, depth: 0 })
      }
    }
  }
  pairs.sort((a, b) => a.open.from - b.open.from)
  // 按 openFrom 扫描，栈中只保留包含当前块的外层块，栈深度即嵌套层级
  const active = []
  for (const pair of pairs) {
    while (active.length > 0) {
      const top = active[active.length - 1]
      // 已结束或与当前块交叉（不规范的嵌套）的块不算外层
      if (top.close.to <= pair.open.from || top.close.to < pair.close.to) active.pop()
      else break
    }
    pair.depth = active.length
    active.push(pair)
  }
  return pairs.map((pair) => ({
    name: pair.name,
    openFrom: pair.open.from,
    openTo: pair.open.to,
    closeFrom: pair.close.from,
    closeTo: pair.close.to,
    bodyFrom: pair.open.to,
    bodyTo: pair.close.from,
    depth: pair.depth
  }))
}

// 在宏标签参数范围内收集变量引用（跳过字符串字面量）
function collectMacroVariables(text, from, to, story, temp) {
  let i = from
  while (i < to) {
    const c = text.charCodeAt(i)
    if (c === 34 || c === 39) {
      const close = text.indexOf(text[i], i + 1)
      if (close !== -1 && close < to) {
        i = close + 1
        continue
      }
      i++
      continue
    }
    if (c === 36 || c === 95) {
      const end = readVarEnd(text, i, to)
      if (end !== -1) {
        if (c === 36) story.add(text.slice(i, end))
        else temp.add(text.slice(i, end))
        i = end
        continue
      }
    }
    i++
  }
}

export function scanVariables(text) {
  const story = new Set()
  const temp = new Set()
  for (const tok of tokenize(text)) {
    if (tok.type === 'variable') story.add(text.slice(tok.from, tok.to))
    else if (tok.type === 'temp') temp.add(text.slice(tok.from, tok.to))
    // 宏标签整体是一个 token，参数里的变量需要在其内部再扫描
    else if (tok.type === 'macro') collectMacroVariables(text, tok.from + 2 + tok.name.length, tok.to - 2, story, temp)
  }
  return { story: [...story].sort(), temp: [...temp].sort() }
}

export function scanMacroNames(text) {
  const names = new Set()
  for (const tok of tokenize(text)) {
    if (tok.type === 'macro') names.add(tok.name)
  }
  return [...names].sort()
}

export function macroTagAt(text, pos) {
  if (typeof text !== 'string' || typeof pos !== 'number') return null
  for (const tok of tokenize(text)) {
    if (tok.from > pos) break
    if ((tok.type === 'macro' || tok.type === 'macroClose') && pos < tok.to) {
      return { name: tok.name, isClose: tok.type === 'macroClose', from: tok.from, to: tok.to }
    }
  }
  return null
}
