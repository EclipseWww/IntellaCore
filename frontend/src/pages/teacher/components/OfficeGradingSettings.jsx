import React, { useState } from 'react';
import { Button, Checkbox, Col, Collapse, Divider, Empty, Input, InputNumber, Modal, Row, Space, Switch, Table, Tag, Upload, message } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import { SettingsSection } from './lessonEdit/SettingsSection';
import { editRule, getEditableValue, includedCount, leaves, linkedChildren, setChildIncluded, setLeaf } from './officeRuleEdit';

const FIELD_LABELS = { argb:'颜色', rgb:'颜色', theme:'主题色', tint:'色调', indexed:'索引色', type:'类型', pattern:'图案', fgColor:'前景色', bgColor:'背景色', style:'线型', color:'颜色', name:'名称', size:'字号', bold:'加粗', italic:'斜体', value:'值' };
const fieldLabel = path => path.length ? path.map(k=>FIELD_LABELS[k] || k).join(' / ') : '要求';
const isNumberInvalid = (original, value) => typeof original === 'number' && (value === null || value === undefined || Number.isNaN(Number(value)));
const coerce = (original, value) => typeof original === 'number' ? Number(value) : typeof original === 'string' ? String(value ?? '') : original === null && value === '' ? null : value;

function requirement(rule) {
  if (rule.expected?.property === 'imageHash') return '使用参考答案中的背景图片';
  return (rule.summary || '—')
    .replace(/，(\d+) 个单元格／\d+ 项检查/g, '，$1 个单元格')
    .replace(/；独立尺寸项，题目要求时启用/g, '')
    .replace(/；可选参数，请按题目要求启用/g, '')
    .replace(/；每格须使用对应函数且计算结果正确；手填数字不得分/g, '；使用对应函数，计算结果正确');
}

export default function OfficeGradingSettings({ settings, groups, accept, busy, requireOriginal = false, onUpload, onDownload, onEnabledChange, onRegenerate, onSave, onRuleChange, onRulesChange, onGroupChange, onTypeChange, getTypeLabel }) {
  const [uploading, setUploading] = useState(null);
  const [editing, setEditing] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const rules = settings.rules || [];
  const enabledScore = rules.filter(r=>r.enabled!==false).reduce((sum,r)=>sum+(Number(r.score)||0),0);
  const disabled = busy || uploading !== null || pendingAction !== null;
  const runAction = async (name, action) => {
    setPendingAction(name);
    try { await action(); }
    finally { setPendingAction(null); }
  };
  const startEdit = (ruleIndex, childIndex, rule) => {
    const { value } = getEditableValue(rule);
    setEditing({ ruleIndex, childIndex, title: rule.address ? `${rule.address} ${rule.property || ''}` : rule.title, original: value, fields: leaves(value).map(f=>({...f,original:f.value})) });
  };
  const editInvalid = editing?.fields.some(f=>isNumberInvalid(f.original,f.value));
  const saveEdit = () => {
    const next = editing.fields.reduce((value,f)=>setLeaf(value,f.path,coerce(f.original,f.value)), editing.original);
    onRulesChange(editRule(rules, editing.ruleIndex, editing.childIndex, next));
    setEditing(null);
  };
  const setField = (index, value) => setEditing({...editing, fields: editing.fields.map((f,i)=>i===index?{...f,value}:f)});
  const editButton = (rule, ruleIndex, childIndex) => getEditableValue(rule) ? <Button type="link" size="small" style={{padding:0}} disabled={disabled} onClick={()=>startEdit(ruleIndex, childIndex, rule)}>编辑</Button> : null;
  const fieldInput = (f, i) => typeof f.original === 'number'
    ? <InputNumber style={{width:'100%'}} value={f.value} onChange={value=>setField(i,value)} />
    : typeof f.original === 'boolean'
      ? <Switch checked={f.value===true} checkedChildren="是" unCheckedChildren="否" onChange={value=>setField(i,value)} />
      : <Input.TextArea autoSize={{minRows:1,maxRows:6}} value={f.value ?? ''} onChange={e=>setField(i,e.target.value)} />;
  const toggleTitle = (parent, childIndex) => {
    const linked = linkedChildren(parent, childIndex);
    return linked.length > 1 ? `${parent.children[childIndex].address} 的公式和结果一起计分` : undefined;
  };
  const columns = [
    { title:'启用', width:64, render:(_,r)=><Switch size="small" checked={r.enabled!==false} disabled={disabled} onChange={enabled=>onRuleChange(r.index,{enabled})} /> },
    { title:'得分点', dataIndex:'title', width:220 },
    { title:'要求', render:(_,r)=><div style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',lineHeight:1.6}}>{requirement(r)}{r.children?.length && includedCount(r) < r.children.length ? <Tag color="orange" style={{marginLeft:6}}>已选 {includedCount(r)}/{r.children.length} 项</Tag> : null}</div> },
    { title:'类型', width:90, render:(_,r)=>getTypeLabel(r.type,r) },
    { title:'分值', width:100, render:(_,r)=><InputNumber min={0} max={100} size="small" disabled={disabled} value={r.score} onChange={score=>onRuleChange(r.index,{score:score || 0})} /> },
    { title:'操作', width:64, render:(_,r)=>editButton(r, r.index) }
  ];
  const upload = async (file, role) => {
    setUploading(role);
    try { await onUpload(file,role); }
    catch(e) { message.error(e.response?.data?.message || '上传失败'); }
    finally { setUploading(null); }
    return false;
  };
  return <SettingsSection title="自动批阅设置" description="上传原始文件和参考答案后自动解析得分点。得分点可开关、改分值，细项可勾选和编辑，改完点“保存批阅配置”。" extra={<Space><span>启用</span><Switch size="small" checked={settings.enabled===true} disabled={disabled} onChange={onEnabledChange} /></Space>}>
    <Row gutter={[16,16]}>
      {['original','reference'].map(role=>{
        const file=settings[role==='original'?'originalFile':'referenceFile'];
        return <Col xs={24} sm={12} key={role}><Space direction="vertical" style={{width:'100%'}}>
          <strong>{role==='original'?'原始文件':'参考答案'}</strong>
          <div>{file?<Tag color={role==='original'?'blue':'green'} onClick={onDownload?()=>onDownload(role):undefined} style={{cursor:onDownload?'pointer':'default',whiteSpace:'normal',overflowWrap:'anywhere'}}>{file.originalName || file.filename}</Tag>:<Tag>未上传</Tag>}</div>
          <Upload accept={accept} showUploadList={false} disabled={disabled} beforeUpload={file=>upload(file,role)}><Button icon={<UploadOutlined />} loading={uploading===role} disabled={disabled && uploading!==role}>{role==='original'?'上传原始文件':'上传参考答案'}</Button></Upload>
        </Space></Col>;
      })}
    </Row>
    <Divider orientation="left" orientationMargin={0}>得分点</Divider>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:8,marginBottom:12}}>
      <span style={{color:'#666'}}>共 {rules.length} 个得分点，启用总分 {Number(enabledScore.toFixed(2))}</span>
      <Space wrap><Button disabled={disabled || !settings.referenceFile || (requireOriginal && !settings.originalFile)} loading={pendingAction==='regenerate'} onClick={()=>runAction('regenerate',onRegenerate)}>重新解析得分点</Button><Button disabled={disabled} loading={pendingAction==='save'} onClick={()=>runAction('save',onSave)}>保存批阅配置</Button></Space>
    </div>
    {groups.length ? <Collapse size="small" defaultActiveKey={groups.slice(0,2).map(g=>g.key)}>
      {groups.map(group=><Collapse.Panel key={group.key} header={<div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}>
        <Space wrap><strong>{group.title}</strong>{group.types?.map(type=><Tag key={type} color={group.items.some(r=>getTypeLabel(r.type,r)===type && r.enabled!==false)?'blue':'default'} style={{cursor:'pointer'}} onClick={e=>{e.stopPropagation();if(!disabled)onTypeChange(group,type);}}>{type}</Tag>)}</Space>
        <Space><Switch size="small" disabled={disabled} checked={group.items.some(r=>r.enabled!==false)} onClick={(checked,e)=>{e.stopPropagation();onGroupChange(group,checked);}} /><span style={{color:'#666'}}>{group.items.filter(r=>r.enabled!==false).length}/{group.items.length} 项</span><Tag color="blue">{Number(group.items.filter(r=>r.enabled!==false).reduce((sum,r)=>sum+(Number(r.score)||0),0).toFixed(2))} 分</Tag></Space>
      </div>}>
        <Table size="small" rowKey={r=>r.id || r.key || r.index} columns={columns} dataSource={group.items} pagination={group.items.length>20?{pageSize:20}:false} scroll={{x:700}} expandable={{rowExpandable:r=>!!r.children?.length,expandedRowRender:r=><Table size="small" rowKey={c=>c.id || c.childIndex} onRow={c=>({style:c.excluded?{color:'#bbb'}:undefined})} pagination={{pageSize:10}} dataSource={r.children.map((c,i)=>({...c,childIndex:i}))} columns={[{title:'计分',width:56,render:(_,c)=><Checkbox checked={!c.excluded} disabled={disabled} title={toggleTitle(r, c.childIndex)} onChange={e=>onRulesChange(setChildIncluded(rules, r.index, c.childIndex, e.target.checked))} />},{title:'单元格／得分点',render:(_,c)=>c.address || c.title},{title:'属性／类型',render:(_,c)=>c.property || getTypeLabel(c.type,c)},{title:'要求',render:(_,c)=><div style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{requirement(c)}</div>},{title:'操作',width:64,render:(_,c)=>editButton(c, r.index, c.childIndex)}]} />}} />
      </Collapse.Panel>)}
    </Collapse>:<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无得分点" />}
    <Modal open={!!editing} title={editing ? `编辑要求：${editing.title}` : ''} okText="确定" cancelText="取消" destroyOnClose onOk={saveEdit} onCancel={()=>setEditing(null)} okButtonProps={{disabled:editInvalid}}>
      {editing && <Space direction="vertical" style={{width:'100%'}}>{editing.fields.map((f,i)=><div key={f.path.join('.') || i}>{editing.fields.length>1 || f.path.length ? <div style={{color:'#666',marginBottom:4}}>{fieldLabel(f.path)}</div> : null}{fieldInput(f,i)}</div>)}</Space>}
    </Modal>
  </SettingsSection>;
}
