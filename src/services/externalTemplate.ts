export const externalTemplateSections = [
  { id: 'customer', title: '客户及联系人', fields: [{ key: 'businessContact', label: '商务对接人员' }] },
  {
    id: 'project',
    title: '项目信息',
    fields: [
      { key: 'businessCategory', label: '业务大类', options: ['项目监理', '建筑设计', '可研与立项', '环评水保', '造价审计', '全过程咨询', '项目代建', '安全服务', '其他'] },
      { key: 'engineeringType', label: '主要工程类型', options: ['水利水电工程', '市政公用工程', '房屋建筑工程', '地质灾害防治', '矿山工程', '电力工程', '公路工程', '机电安装工程', '冶炼工程', '化工石油工程', '农林工程', '铁路工程', '航天航空工程', '通信工程', '其他'] },
    ],
  },
  {
    id: 'tender',
    title: '招标信息',
    fields: [
      { key: 'questionDeadline', label: '质疑截止时间', kind: 'date' as const },
      { key: 'directorFree', label: '是否要求总监无在建工程', options: ['是', '否'] },
    ],
  },
  {
    id: 'charges',
    title: '报名费及保证金',
    fields: [
      { key: 'registrationFeeRequired', label: '是否需要报名费', options: ['是', '否'] },
      { key: 'registrationFee', label: '报名费（元）', kind: 'money' as const, when: 'registrationFee' as const },
      { key: 'bondType', label: '保证金类型', options: ['免保证金', '投标保证金', '投标保函费'] },
      { key: 'bondAmount', label: '保证金／保函费（元）', kind: 'money' as const, when: 'bond' as const },
      { key: 'bondDeadline', label: '保证金截止时间', kind: 'date' as const },
      { key: 'paymentMethod', label: '支付形式', options: ['转账', '电汇', '支票', '银行汇票', '现金', '保函', '不适用', '其他'] },
    ],
  },
  { id: 'owner', title: '业主单位', fields: [{ key: 'ownerContact', label: '业主联系人' }, { key: 'ownerPhone', label: '业主联系方式' }] },
  { id: 'agency', title: '招标代理机构', fields: [{ key: 'agencyName', label: '代理机构名称' }, { key: 'agencyContact', label: '代理机构联系人' }, { key: 'agencyPhone', label: '代理机构联系方式' }] },
  { id: 'contractor', title: '参标单位', fields: [{ key: 'contractorName', label: '参标单位名称' }, { key: 'contractorContact', label: '参标单位联系人' }, { key: 'contractorPhone', label: '参标单位联系方式' }] },
] as const

export const tenderEntrustmentOptions = {
  qualification: ['001-水利施工监理', '002-水保监理', '003-水利建设环境监理', '004-机电金结制造监理', '005-市政监理', '006-房建监理', '007-地灾监理', '008-电力监理', '009-矿山监理', '010-公路监理', '011-信息化监理', '012-造价', '013-工程咨询', '014-网络信息监理', '015-机电安装工程', '016-其他', '017-地灾施工'],
  level: ['甲级', '乙级', '丙级', '丁级', '不定级'],
  scope: ['建设工程总投资', '监理项目投资额'],
  definition: ['投资估算', '设计概算', '施工预算', '建安造价', '其他'],
} as const
