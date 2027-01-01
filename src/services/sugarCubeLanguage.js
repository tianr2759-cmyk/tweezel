// SugarCube 2 的 CodeMirror 6 流式语法高亮（逐行解析，只负责着色）。
// 注释、字符串、宏标签、链接与变量映射到标准高亮标签，其余字符返回 null 交给主题。
import { StreamLanguage } from '@codemirror/language'

const OP_WORDS = new Set(['is', 'isnot', 'gte', 'lte', 'gt', 'lt', 'eq', 'neq', 'and', 'or', 'not', 'to'])

const isLetterCc = (cc) => (cc >= 65 && cc <= 90) || (cc >= 97 && cc <= 122)
const isDigitCc = (cc) => cc >= 48 && cc <= 57
const isWordCc = (cc) => isLetterCc(cc) || isDigitCc(cc) || cc === 95

// 读取 $name / _name 的结束位置，规则与 sugarCube.js 保持一致
function readVarEnd(line, pos, limit) {
  const sigil = line.charCodeAt(pos)
  if (sigil !== 36 && sigil !== 95) return -1
  if (sigil === 95 && pos > 0 && isWordCc(line.charCodeAt(pos - 1))) return -1
  const start = pos + 1
  if (start >= limit) return -1
  const first = line.charCodeAt(start)
  if (!isLetterCc(first) && first !== 95) return -1
  let j = start + 1
  while (j < limit && isWordCc(line.charCodeAt(j))) j++
  return j
}

// 读取宏名的结束位置
function readIdentEnd(line, pos, limit) {
  if (pos >= limit) return -1
  const first = line.charCodeAt(pos)
  if (!isLetterCc(first) && first !== 95) return -1
  let j = pos + 1
  while (j < limit && isWordCc(line.charCodeAt(j))) j++
  return j
}

// 识别字符串、变量、数字与操作符等简单 token，返回 { to, token }；无法识别返回 null
function simpleToken(line, pos, limit) {
  const ch = line[pos]
  if (ch === '"' || ch === "'") {
    const close = line.indexOf(ch, pos + 1)
    if (close !== -1 && close < limit) return { to: close + 1, token: 'string' }
    return { to: pos + 1, token: null }
  }
  if (ch === '$' || ch === '_') {
    const end = readVarEnd(line, pos, limit)
    if (end === -1) return { to: pos + 1, token: null }
    return { to: end, token: ch === '$' ? 'variableName.special' : 'variableName' }
  }
  const cc = line.charCodeAt(pos)
  if (isDigitCc(cc)) {
    let j = pos + 1
    while (j < limit && isDigitCc(line.charCodeAt(j))) j++
    if (j + 1 < limit && line.charCodeAt(j) === 46 && isDigitCc(line.charCodeAt(j + 1))) {
      j += 2
      while (j < limit && isDigitCc(line.charCodeAt(j))) j++
    }
    const prevCc = pos > 0 ? line.charCodeAt(pos - 1) : 0
    const nextCc = j < limit ? line.charCodeAt(j) : 0
    const prevOk = !isWordCc(prevCc) && prevCc !== 46
    const nextOk = !isWordCc(nextCc) && !(nextCc === 46 && j + 1 < limit && isDigitCc(line.charCodeAt(j + 1)))
    return { to: j, token: prevOk && nextOk ? 'number' : null }
  }
  if (isLetterCc(cc)) {
    let j = pos + 1
    while (j < limit && isWordCc(line.charCodeAt(j))) j++
    const prevOk = pos === 0 || !isWordCc(line.charCodeAt(pos - 1))
    if (prevOk && j - pos <= 5 && OP_WORDS.has(line.slice(pos, j))) return { to: j, token: 'operator' }
    return { to: j, token: null }
  }
  return null
}

function token(stream, state) {
  const line = stream.string
  // 行首重置宏参数状态（宏标签只存在于同一行内）
  if (stream.sol()) state.macroEnd = -1

  // 跨行的 /* */ 注释续行
  if (state.inBlockComment) {
    const close = line.indexOf('*/', stream.pos)
    if (close === -1) {
      stream.skipToEnd()
      return 'comment'
    }
    stream.pos = close + 2
    state.inBlockComment = false
    return 'comment'
  }
  // 跨行的 <!-- --> 注释续行
  if (state.inHtmlComment) {
    const close = line.indexOf('-->', stream.pos)
    if (close === -1) {
      stream.skipToEnd()
      return 'comment'
    }
    stream.pos = close + 3
    state.inHtmlComment = false
    return 'comment'
  }

  if (stream.eatSpace()) return null
  const pos = stream.pos

  // 宏标签参数区域：名称之后、结尾 >> 之前的部分按参数类型着色
  if (state.macroEnd > pos) {
    const end = state.macroEnd
    if (pos >= end - 2) {
      stream.pos = end
      state.macroEnd = -1
      return 'tagName'
    }
    const simple = simpleToken(line, pos, end - 2)
    if (simple) {
      stream.pos = simple.to
      return simple.token
    }
    stream.pos = pos + 1
    return null
  }

  const ch = line[pos]

  if (ch === '/') {
    const next = line.charCodeAt(pos + 1)
    if (next === 47) {
      stream.skipToEnd()
      return 'comment'
    }
    if (next === 42) {
      const close = line.indexOf('*/', pos + 2)
      if (close === -1) {
        state.inBlockComment = true
        stream.skipToEnd()
        return 'comment'
      }
      stream.pos = close + 2
      return 'comment'
    }
    stream.pos = pos + 1
    return null
  }

  if (ch === '<') {
    if (line.startsWith('<!--', pos)) {
      const close = line.indexOf('-->', pos + 4)
      if (close === -1) {
        state.inHtmlComment = true
        stream.skipToEnd()
        return 'comment'
      }
      stream.pos = close + 3
      return 'comment'
    }
    if (line.charCodeAt(pos + 1) === 60) {
      // 宏标签：同一行内必须有 >>，否则 << 视为普通文本
      const close = line.indexOf('>>', pos + 2)
      if (close !== -1) {
        if (line.charCodeAt(pos + 2) === 47) {
          const nameEnd = readIdentEnd(line, pos + 3, line.length)
          if (nameEnd === close) {
            stream.pos = close + 2
            return 'tagName'
          }
        } else {
          const nameEnd = readIdentEnd(line, pos + 2, line.length)
          if (nameEnd !== -1) {
            stream.pos = nameEnd
            state.macroEnd = close + 2
            return 'tagName'
          }
        }
      }
      stream.pos = Math.min(pos + 2, line.length)
      return null
    }
    let j = pos + 1
    if (line.charCodeAt(j) === 47) j++
    if (isLetterCc(line.charCodeAt(j))) {
      const close = line.indexOf('>', pos + 2)
      if (close !== -1) {
        stream.pos = close + 1
        return 'tagName'
      }
    }
    stream.pos = pos + 1
    return null
  }

  if (ch === '[' && line.charCodeAt(pos + 1) === 91) {
    const close = line.indexOf(']]', pos + 2)
    if (close !== -1) {
      const nested = line.indexOf('[[', pos + 2)
      if (nested === -1 || nested > close) {
        stream.pos = close + 2
        return 'labelName'
      }
    }
    stream.pos = Math.min(pos + 2, line.length)
    return null
  }

  const simple = simpleToken(line, pos, line.length)
  if (simple) {
    stream.pos = simple.to
    return simple.token
  }
  stream.pos = pos + 1
  return null
}

export const sugarCubeLanguage = StreamLanguage.define({
  name: 'sugarcube',
  startState: () => ({ inBlockComment: false, inHtmlComment: false, macroEnd: -1 }),
  // macroEnd 只在单行内有意义，保存状态时重置
  copyState: (state) => ({ inBlockComment: state.inBlockComment, inHtmlComment: state.inHtmlComment, macroEnd: -1 }),
  token
})
