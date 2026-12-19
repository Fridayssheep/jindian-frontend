import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { collectButtonSources, isOperationLabel, validateButtonStyles } from './check-button-style.mjs'

test('独立管理入口不能登记成名称导航', () => {
  for (const label of ['前往账套管理', '前往人员管理', '管理资料', '配置账号权限', '字典诊断工具', '查看', '更换', '选择']) {
    assert.equal(isOperationLabel(label), true, label)
  }
})

test('条件按钮只判断显示分支，忽略条件中的字符串', () => {
  for (const label of [
    "{{ mode === 'people' ? '前往账套管理' : '前往人员管理' }}",
    "{{ state === 'selected' ? '更换' : '选择' }}",
    "{{ mode === 'people' ? (selected ? '更换' : '选择') : '管理资料' }}",
  ]) assert.equal(isOperationLabel(label), true, label)
})

test('内容名称及无法确定的表达式不误判为业务动作', () => {
  for (const label of ['项目名称', '委托编号', "{{ mode === '管理资料' ? '客户名称' : '业主名称' }}", "{{ selected ? '查看' : row.name }}", "{{ invalid ? }}"]) {
    assert.equal(isOperationLabel(label), false, label)
  }
})

async function scanFixture(t, template, style = '') {
  const directory = await mkdtemp(join(tmpdir(), 'jindian-button-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, 'Example.vue'), `<template>${template}</template><style>${style}</style>`)
  return collectButtonSources(directory)
}

test('检查真实模板的操作列、按钮间距、无障碍标签和局部尺寸覆盖', async t => {
  const inventory = await scanFixture(t, `
    <ElTableColumn label="操作"><el-button>查看</el-button></ElTableColumn>
    <div><el-button>保存</el-button><el-button>取消</el-button></div>
    <table-row-actions><action-button size="small"/></table-row-actions>
  `, '.example .el-button { padding: 1px; }')
  const errors = validateButtonStyles(inventory, []).failures.join('\n')
  for (const check of [/紧凑操作绕过/, /多个页面级按钮/, /不允许自行改变/, /缺少中文 aria-label/, /局部样式覆盖/]) {
    assert.match(errors, check)
  }
})

test('例外必须按文件、标签、文案和次数匹配，登记也不能放行业务动作', async t => {
  const inventory = await scanFixture(t, '<a>项目名称</a><ActionButton aria-label="删除"/>')
  const exception = { file: inventory.templates[0].file, tag: 'a', label: '项目名称', count: 1, reason: '导航' }
  assert.deepEqual(validateButtonStyles(inventory, [exception]).failures, [])
  assert.match(validateButtonStyles(inventory, []).failures.join('\n'), /未登记/)
  assert.match(validateButtonStyles(inventory, [{ ...exception, count: 2 }]).failures.join('\n'), /数量变化/)
  const action = await scanFixture(t, '<a>删除</a>')
  const registered = { ...exception, file: action.templates[0].file, label: '删除' }
  assert.match(validateButtonStyles(action, [registered]).failures.join('\n'), /业务动作必须使用/)
})
