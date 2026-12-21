/*
 * @Description: highlight.js 按需核心注册模块（仅加载 18 种高频技术博客语言，避免全量打包 190+ 语言定义）
 */

import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import css from 'highlight.js/lib/languages/css';
import diff from 'highlight.js/lib/languages/diff';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import go from 'highlight.js/lib/languages/go';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import markdown from 'highlight.js/lib/languages/markdown';
import python from 'highlight.js/lib/languages/python';
import rust from 'highlight.js/lib/languages/rust';
import scss from 'highlight.js/lib/languages/scss';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';

const languageMap = {
  bash,
  sh: bash,
  shell: bash,
  c,
  cpp,
  css,
  diff,
  dockerfile,
  docker: dockerfile,
  go,
  java,
  javascript,
  js: javascript,
  jsx: javascript,
  json,
  markdown,
  md: markdown,
  python,
  py: python,
  rust,
  rs: rust,
  scss,
  sql,
  typescript,
  ts: typescript,
  tsx: typescript,
  xml,
  html: xml,
  yaml,
  yml: yaml
};

Object.entries(languageMap).forEach(([name, definition]) => {
  hljs.registerLanguage(name, definition);
});

/**
 * 安全执行代码高亮，对未注册语言降级为纯文本转义避免抛错
 *
 * @param code 原始代码字符串
 * @param language 代码块语言标识
 * @returns 高亮后的 HTML 字符串
 */
export function highlightCode(code: string, language?: string): string {
  const normalizedLang = (language || '').trim().toLowerCase();
  if (normalizedLang && hljs.getLanguage(normalizedLang)) {
    return hljs.highlight(code, { language: normalizedLang }).value;
  }
  return hljs.highlightAuto(code).value;
}

export default hljs;
