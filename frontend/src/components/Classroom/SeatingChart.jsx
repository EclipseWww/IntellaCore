import React, { useMemo, useState, useEffect } from 'react';
import { Tooltip, Popover, Popconfirm, Modal, Input, message, Form, Select, InputNumber, Tabs, Button, Switch } from 'antd';
import { SettingOutlined, CloseOutlined } from '@ant-design/icons';
import api from '../../services/api';
import { classAPI, classroomLayoutAPI } from '../../services/api';
import { addStudentPoints } from '../../services/achievementService';
import { HelpSeatPanel } from './HelpQueue';
import './SeatingChart.css';

// 座位组号标签：浅色底 + 深色字，按组号循环取色
const GROUP_TAG_COLORS = [
  { bg: '#e6f4ff', fg: '#0958d9', bd: '#91caff' },
  { bg: '#f6ffed', fg: '#389e0d', bd: '#b7eb8f' },
  { bg: '#fff7e6', fg: '#d46b08', bd: '#ffd591' },
  { bg: '#f9f0ff', fg: '#531dab', bd: '#d3adf7' },
  { bg: '#e6fffb', fg: '#08979c', bd: '#87e8de' },
  { bg: '#fff0f6', fg: '#c41d7f', bd: '#ffadd2' },
  { bg: '#fcffe6', fg: '#7cb305', bd: '#eaff8f' },
  { bg: '#f0f5ff', fg: '#1d39c4', bd: '#adc6ff' }
];
export const groupTagColor = (n) => GROUP_TAG_COLORS[(Math.max(1, Number(n) || 1) - 1) % GROUP_TAG_COLORS.length];

// 本课时作业完成情况分三档：没交、交了一部分、全交了（没有要交的作业时不上色）
export const submissionLevel = (stats) => {
  if (!stats?.total) return null;
  if (stats.submitted >= stats.total) return 'done';
  return stats.submitted > 0 ? 'part' : 'none';
};
const LEVEL_LEGEND = [['none', '未交'], ['part', '部分'], ['done', '全交']];
// 等级配色：A 绿、B 蓝、C 橙、D/F 红（与平日成绩页一致）
const gradeTone = (grade) => (!grade ? 'none' : grade.startsWith('A') ? 'good' : grade.startsWith('B') ? 'fine' : grade.startsWith('C') ? 'mid' : 'low');
const fmt1 = n => (Math.round(Number(n) * 10) / 10).toFixed(1);

const isTeacherUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}').role === 'teacher';
  } catch {
    return false;
  }
};

const SeatingChart = ({ students = [], onUpdateSeat, classId, extraActions, helpBySeat = {}, helpNow = Date.now, onHelpChanged, highlightStudentId = null, groupBySeat = null }) => {
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [seatInput, setSeatInput] = useState('');
  // 点座位或名单弹出的学生卡片：记录打开的是哪一个（“seat:学生”或“list:学生”，未在线的学生座位和名单里各有一个，只开点的那个）
  const [menuFor, setMenuFor] = useState(null);
  // 自动弹出的举手：老师点了关闭的求助不再自动弹出
  const [dismissedHelp, setDismissedHelp] = useState(() => new Set());
  const teacherMode = useMemo(isTeacherUser, []);

  // 添加调整积分相关状态
  const [adjustPointsLoading, setAdjustPointsLoading] = useState(false);
  const [adjustPointsForm] = Form.useForm();
  const [activeTabKey, setActiveTabKey] = useState('1');  // 添加标签页状态
  const [layouts, setLayouts] = useState([]);
  const [selectedLayoutId, setSelectedLayoutId] = useState(null);
  const [skipSeatSelection, setSkipSeatSelection] = useState(false);

  // 计算最大行列数和分离有座位和无座位的学生
  const { maxRows, maxCols, seatMap, offlineStudents, noSeatStudents } = useMemo(() => {
    let maxRow = 0;
    let maxCol = 0;
    const map = {};
    const offline = [];
    const noSeat = [];

    // 先处理所有学生
    students.forEach(student => {
      // 未分配座位的学生
      if (!student.seatNumber) {
        noSeat.push(student);
        return;
      }

      // 处理有座位的学生
      const match = student.seatNumber.match(/([A-Z])(\d+)/);
      if (match) {
        const col = match[1].charCodeAt(0) - 65;
        const row = parseInt(match[2]) - 1;

        // 更新最大行列值
        maxCol = Math.max(maxCol, col);
        maxRow = Math.max(maxRow, row);

        // 无论是否在线，都在座位图上占位；离线学生将以灰色显示
        const isOnlineNow = !!student.isOnlineNow;
        map[student.seatNumber] = student;
        if (!isOnlineNow) {
          // 不在线（含被强制下线）放入未在线列表
          offline.push(student);
        }
      } else {
        // 座位号格式有问题的学生
        noSeat.push(student);
      }
    });

    return {
      maxRows: maxRow + 1,
      maxCols: maxCol + 1,
      seatMap: map,
      offlineStudents: offline,
      noSeatStudents: noSeat
    };
  }, [students]);

  // 加载机房布局选项与当前班级设置的机房布局
  useEffect(() => {
    const fetchLayoutsAndSetting = async () => {
      try {
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        if (user?.role !== 'teacher' || !classId) return;

        const layoutList = await classroomLayoutAPI.getLayouts();
        setLayouts(layoutList || []);

        const details = await classAPI.getClassDetails(classId);
        const data = details?.data || details;
        setSkipSeatSelection(!!data?.skipSeatSelection);
        if (data?.selectedClassroomLayout?._id) {
          setSelectedLayoutId(data.selectedClassroomLayout._id);
        } else if ((layoutList || []).length > 0) {
          setSelectedLayoutId(layoutList[0]._id);
        }
      } catch (e) {
        // 忽略错误
      }
    };
    fetchLayoutsAndSetting();
  }, [classId]);

  // 打开“学生管理”弹窗：tab 为 '1' 换座位、'2' 调积分
  const openStudentModal = (student, tab = '1') => {
    setMenuFor(null);
    setSelectedStudent(student);
    setIsModalVisible(true);
    setSeatInput('');
    // 重置表单
    adjustPointsForm.resetFields();
    adjustPointsForm.setFieldsValue({
      operationType: 'add',
      amount: 10,
      reason: ''
    });
    setActiveTabKey(tab);
  };

  // 提交调整积分
  const handleSubmitAdjustPoints = async () => {
    try {
      const values = await adjustPointsForm.validateFields();

      if (!selectedStudent) {
        message.error('未选择学生');
        return;
      }

      const { amount, reason, operationType } = values;

      if (!amount || amount <= 0) {
        message.error('请输入大于0的积分数值');
        return;
      }

      setAdjustPointsLoading(true);

      // 根据操作类型设置积分值（增加为正数，扣除为负数）
      const pointsAmount = operationType === 'add' ? amount : -amount;

      const response = await addStudentPoints(
        selectedStudent._id,
        pointsAmount,
        reason || (pointsAmount > 0 ? '教师奖励积分' : '教师扣除积分')
      );

      if (response.success) {
        message.success(`积分${pointsAmount > 0 ? '增加' : '扣除'}成功，当前积分：${response.newBalance}`);
        setIsModalVisible(false);
        setSelectedStudent(null);
      } else {
        message.error(response.message || '操作失败');
      }
    } catch (error) {
      console.error('调整积分失败:', error);
      message.error('调整积分失败: ' + (error.response?.data?.message || error.message));
    } finally {
      setAdjustPointsLoading(false);
    }
  };

  // 处理标签页切换
  const handleTabChange = (key) => {
    setActiveTabKey(key);
  };

  // 处理模态框确认按钮点击
  const handleModalOk = async () => {
    // 根据当前标签页执行不同的操作
    if (activeTabKey === '1') {
      // 座位分配标签页
      // 如果输入为空且是老师操作,则视为清空座位号
      const isTeacher = JSON.parse(localStorage.getItem('user') || '{}').role === 'teacher';
      const shouldClearSeat = !seatInput && isTeacher;

      if (!shouldClearSeat && !seatInput) {
        message.error('请输入座位号');
        return;
      }

      if (!shouldClearSeat) {
        const upperSeat = seatInput.toUpperCase();
        // 验证座位号格式
        const isValidSeat = /^[A-Z][1-9][0-9]*$/.test(upperSeat);
        if (!isValidSeat) {
          message.error('座位号格式不正确，请输入如 A1、B2 的格式');
          return;
        }

        // 检查座位是否已被占用(排除当前选中的学生)
        if (seatMap[upperSeat] && seatMap[upperSeat]._id !== selectedStudent._id) {
          message.error('该座位已被占用');
          return;
        }
      }

      try {
        // 调用后端 API 更新座位
        // 带上班级：教学班的座位与行政班分开保存
        await api.post('/auth/update-seat', {
          userId: selectedStudent._id,
          classId,
          seatNumber: shouldClearSeat ? null : seatInput.toUpperCase()
        });

        // 更新本地存储中该学生的座位信息
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        if (user._id === selectedStudent._id) {
          const updatedUser = {
            ...user,
            seatNumber: shouldClearSeat ? null : seatInput.toUpperCase()
          };
          localStorage.setItem('user', JSON.stringify(updatedUser));
        }

        message.success(shouldClearSeat ? '已清空座位号' : '座位分配成功');
        setIsModalVisible(false);
        setSelectedStudent(null);
        setSeatInput('');

        // 更新学生列表中的座位信息
        const updatedStudents = students.map(student => {
          if (student._id === selectedStudent._id) {
            // 如果是被修改的学生,更新座位号
            return { ...student, seatNumber: shouldClearSeat ? null : seatInput.toUpperCase() };
          }
          return student;
        });

        // 调用父组件的 onUpdateSeat 回调
        if (onUpdateSeat) {
          onUpdateSeat(updatedStudents);
        }
      } catch (error) {
        message.error(error.response?.data?.message || '座位分配失败');
      }
    } else if (activeTabKey === '2') {
      // 调整积分标签页
      await handleSubmitAdjustPoints();
    }
  };

  const refreshStudents = () => {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('refresh-class-students'));
    }
  };

  const handleForceLogout = async (student) => {
    setMenuFor(null);
    if (!classId) {
      message.warning('请先选择班级');
      return;
    }
    try {
      await classAPI.forceLogoutStudent(classId, student._id);
      message.success('已强制下线该学生');
      refreshStudents();
    } catch (e) {
      message.error(e?.response?.data?.message || '操作失败');
    }
  };

  const handleLayoutChange = async (val) => {
    setSelectedLayoutId(val);
    if (!classId) return;
    try {
      await classAPI.updateClassSettings(classId, { selectedClassroomLayout: val });
      message.success('教室设置已更新');
    } catch (e) {
      message.error(e?.response?.data?.message || '更新教室失败');
    }
  };

  const handleSeatSelectionChange = async (on) => {
    if (!classId) return;
    try {
      await classAPI.updateClassSettings(classId, { skipSeatSelection: !on });
      setSkipSeatSelection(!on);
      message.success(on ? '已开启' : '已关闭');
    } catch (e) {
      message.error(e?.response?.data?.message || '设置失败');
    }
  };

  const confirmClearSeats = () => {
    if (!classId) {
      message.warning('请先选择班级');
      return;
    }
    Modal.confirm({
      title: '确认清空座位',
      content: '将清空本班所有学生的座位号，是否继续？',
      okText: '清空',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          const res = await classAPI.clearClassSeats(classId);
          message.success(res?.message || '已清空班级座位号');
          const updatedStudents = students.map(s => ({ ...s, seatNumber: null }));
          if (onUpdateSeat) onUpdateSeat(updatedStudents);
        } catch (e) {
          message.error(e?.response?.data?.message || '清空座位失败');
        }
      }
    });
  };

  const confirmLogoutAll = () => {
    if (!classId) {
      message.warning('请先选择班级');
      return;
    }
    Modal.confirm({
      title: '确认全班下线',
      content: '将强制下线本班所有在线学生，是否继续？',
      okText: '确认下线',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          const res = await classAPI.forceLogoutAllStudents(classId);
          message.success(res?.message || '已强制下线全班学生');
          refreshStudents();
        } catch (e) {
          message.error(e?.response?.data?.message || '全班下线失败');
        }
      }
    });
  };

  // 点座位或名单弹出的学生卡片：平日成绩、本课时各活动得分、举手，以及换座位、调积分、下线
  const renderStudentCard = (student) => {
    const online = !!student.isOnlineNow;
    const help = student.seatNumber ? helpBySeat[student.seatNumber] : null;
    const stats = student.submissionStats;
    return (
      <div className="sc-card" data-student-card={student._id}>
        {/* 一行：姓名、座位号、在线状态、平日成绩 */}
        <div className="sc-card-head">
          <span className="sc-card-name">{student.name}</span>
          <span className="sc-card-seat">{student.seatNumber || '无座位'}</span>
          <span className={`sc-card-online${online ? ' is-on' : ''}`}>{online ? '在线' : '未在线'}</span>
          {student.dailyScore != null && (
            <span className="sc-card-daily" data-daily-score>
              平日成绩 <b>{fmt1(student.dailyScore)}</b>
              {student.grade && <b className={`sc-grade is-${gradeTone(student.grade)}`}>{student.grade}</b>}
            </span>
          )}
        </div>
        {help && (
          <div className="sc-card-section sc-card-help-panel" style={{ '--sc-help': help.color }}>
            {help.request ? (
              <HelpSeatPanel request={help.request} now={helpNow} reload={onHelpChanged} onDone={() => setMenuFor(null)} />
            ) : (
              <span>举手{help.text ? `：${help.text}` : ''}</span>
            )}
          </div>
        )}
        {stats?.total ? (
          <div className="sc-card-section">
            <div className="sc-card-label">
              <span>本课时 {stats.submitted}/{stats.total}</span>
            </div>
            {(stats.items || []).map(item => (
              <div key={item.id} className={`sc-card-item${item.done ? '' : ' is-todo'}`}>
                <span className="sc-card-item-title">{item.title}</span>
                {/* 和“提交情况”抽屉一样：打字显示速度、测验显示正确率，颜色也一致；悬停看详情 */}
                <Tooltip title={item.detail || null} placement="left">
                  <span className={`sc-card-item-val is-${item.tone || 'default'}`}>{item.text}</span>
                </Tooltip>
              </div>
            ))}
          </div>
        ) : null}
        <div className="sc-card-actions">
          <Button size="small" onClick={() => openStudentModal(student, '1')}>换座位</Button>
          <Button size="small" onClick={() => openStudentModal(student, '2')}>调积分</Button>
          {teacherMode && online && (
            <Popconfirm
              title={`让 ${student.name} 下线？`}
              okText="下线"
              okButtonProps={{ danger: true }}
              cancelText="取消"
              onConfirm={() => handleForceLogout(student)}
            >
              <Button size="small" danger autoInsertSpace={false}>下线</Button>
            </Popconfirm>
          )}
        </div>
      </div>
    );
  };

  // 把学生卡片挂到座位或名单上（点击打开）
  const withStudentCard = (student, node, where) => (
    <Popover
      key={student._id}
      trigger="click"
      placement="bottom"
      arrow={false}
      overlayClassName="sc-card-popover"
      open={menuFor === `${where}:${student._id}`}
      onOpenChange={(open) => setMenuFor(open ? `${where}:${student._id}` : null)}
      content={() => renderStudentCard(student)}
      destroyTooltipOnHide
    >
      {node}
    </Popover>
  );

  // 最需要老师马上处理的举手：“等老师”的里面等得最久的一条（派单中、同学帮忙、老师辅导的已经有人在处理）
  // 自动在座位上弹出；老师打开了任意一张学生卡片时先收起，免得叠在一起
  const urgentSeat = useMemo(() => {
    let best = null;
    Object.entries(helpBySeat).forEach(([seatNo, h]) => {
      if (h.kind !== 'waiting' || !h.request || dismissedHelp.has(h.request._id) || !seatMap[seatNo]) return;
      if (!best || h.request.createdAt < best[1].request.createdAt) best = [seatNo, h];
    });
    return best ? best[0] : null;
  }, [helpBySeat, dismissedHelp, seatMap]);

  const renderUrgentHelp = (student, help) => (
    // 弹出框在 React 里仍挂在座位下面，点击会冒泡到座位并打开学生卡片，这里拦住
    <div className="sc-urgent" data-urgent-help={student._id} onClick={e => e.stopPropagation()}>
      <div className="sc-urgent-head">
        <span className="sc-card-name">{student.name}</span>
        <span className="sc-card-seat">{student.seatNumber}</span>
        <button
          type="button"
          className="sc-urgent-close"
          aria-label="收起"
          title="收起，不再自动弹出这一条"
          onClick={() => setDismissedHelp(prev => new Set(prev).add(help.request._id))}
        >
          <CloseOutlined />
        </button>
      </div>
      <HelpSeatPanel request={help.request} now={helpNow} reload={onHelpChanged} />
    </div>
  );

  const renderSeat = (col, row) => {
    const seatNumber = `${String.fromCharCode(65 + col)}${row + 1}`;
    const student = seatMap[seatNumber];
    // A1 在讲台一侧的右下角：行列都倒过来排
    const pos = { gridRow: maxRows - row, gridColumn: maxCols - col };
    if (!student) {
      return (
        <div key={seatNumber} className="sc-seat is-empty" data-seat={seatNumber} style={pos}>
          <span className="sc-seat-no">{seatNumber}</span>
        </div>
      );
    }

    const isOnline = !!student.isOnlineNow;
    const help = helpBySeat[seatNumber];
    const picked = !!(highlightStudentId && String(student._id) === String(highlightStudentId));
    const groupNo = groupBySeat ? groupBySeat[String(student._id)] : null;
    const stats = student.submissionStats;
    // 不在线时不按作业标色，整块变灰
    const level = isOnline ? submissionLevel(stats) : null;
    const className = [
      'sc-seat',
      isOnline ? 'is-online' : 'is-offline',
      level ? `is-${level}` : '',
      help ? 'has-help' : '',
      picked ? 'seat-pick-highlight' : ''
    ].filter(Boolean).join(' ');
    const groupColor = groupNo ? groupTagColor(groupNo) : null;

    const seat = (
      <div
        className={className}
        data-seat={seatNumber}
        // 举手：按状态描边（红=等老师，橙=派单中，蓝=同学帮忙，绿=老师辅导）
        style={help ? { ...pos, '--sc-help': help.color } : pos}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter') setMenuFor(`seat:${student._id}`); }}
      >
        <div className="sc-seat-row">
          <span className="sc-seat-no">{seatNumber}</span>
          <span className="sc-seat-tags">
            {groupNo ? (
              <span
                className="sc-group-tag"
                data-group-tag={groupNo}
                style={{ color: groupColor.fg, borderColor: groupColor.bd }}
              >
                {groupNo}组
              </span>
            ) : null}
            {student.grade && (
              <span className={`sc-grade is-${gradeTone(student.grade)}`} data-seat-grade>{student.grade}</span>
            )}
          </span>
        </div>
        <div className="sc-seat-name">{student.name}</div>
        <div className="sc-seat-row sc-seat-foot">
          <span data-seat-count>{stats?.total ? `${stats.submitted}/${stats.total}` : ''}</span>
        </div>
        {help && (
          <Popover
            open={urgentSeat === seatNumber && !menuFor}
            trigger={[]}
            placement="top"
            overlayClassName="sc-card-popover sc-urgent-popover"
            content={() => renderUrgentHelp(student, help)}
          >
            <span className="sc-help-badge" data-help-badge>
              {help.order} · {help.label || ''}
            </span>
          </Popover>
        )}
      </div>
    );

    return withStudentCard(student, seat, 'seat');
  };

  const renderGrid = () => {
    const grid = [];
    for (let row = 0; row < maxRows; row++) {
      for (let col = 0; col < maxCols; col++) {
        grid.push(renderSeat(col, row));
      }
    }
    return grid;
  };

  const renderChip = (student, type) => withStudentCard(student, (
    <button type="button" className={`sc-person is-${type}`} data-student-chip={student._id}>
      <span>{student.name}</span>
      <span className="sc-person-seat">{student.seatNumber || ''}</span>
    </button>
  ), 'list');

  const settingsPanel = (
    <div className="sc-settings">
      <div className="sc-settings-row">
        <span>教室</span>
        <Select
          size="small"
          style={{ width: 150 }}
          placeholder="选择教室"
          value={selectedLayoutId}
          onChange={handleLayoutChange}
          options={(layouts || []).map(l => ({ label: l.name, value: l._id }))}
        />
      </div>
      <div className="sc-settings-row">
        <Tooltip title="关闭后，没有座位的学生登录时不进入选座页" mouseEnterDelay={0.3}>
          <span style={{ cursor: 'help' }}>登录后选座位</span>
        </Tooltip>
        <Switch size="small" checked={!skipSeatSelection} onChange={handleSeatSelectionChange} />
      </div>
      <Button danger block size="small" onClick={confirmClearSeats}>清空班级座位</Button>
    </div>
  );

  return (
    <div className="cc-panel sc-panel">
      <div className="sc-main">
        <div
          className="sc-grid"
          // 和原来一样按宽度平分各列，座位在格子里居中；每列最宽 170px，超宽屏也不会散得太开
          style={{ gridTemplateColumns: `repeat(${maxCols}, minmax(96px, 1fr))`, maxWidth: maxCols * 170 }}
        >
          {renderGrid()}
        </div>
        <div className="sc-desk">讲台</div>
      </div>

      <div className="sc-side">
        <div className="sc-legend">
          {LEVEL_LEGEND.map(([key, label]) => (
            <span key={key}><i className={`sc-level-dot is-${key}`} />{label}</span>
          ))}
          <span><i className="sc-level-dot is-offline" />未在线</span>
        </div>

        {offlineStudents.length > 0 && (
          <div className="sc-list">
            <div className="sc-list-title">未在线 <b>{offlineStudents.length}</b></div>
            <div className="sc-people">{offlineStudents.map(s => renderChip(s, 'offline'))}</div>
          </div>
        )}

        {noSeatStudents.length > 0 && (
          <div className="sc-list">
            <div className="sc-list-title">未分配座位 <b>{noSeatStudents.length}</b></div>
            <div className="sc-people">{noSeatStudents.map(s => renderChip(s, 'noseat'))}</div>
          </div>
        )}

        {extraActions && <div>{extraActions}</div>}

        {teacherMode && (
          <div className="sc-side-foot">
            <Popover trigger="click" placement="topLeft" content={settingsPanel} title="座位设置">
              <Button size="small" icon={<SettingOutlined />}>座位设置</Button>
            </Popover>
            <Button size="small" danger type="text" onClick={confirmLogoutAll}>全班下线</Button>
          </div>
        )}
      </div>

      <Modal
        title={`学生管理 - ${selectedStudent?.name || ''}`}
        open={isModalVisible}
        onOk={handleModalOk}
        onCancel={() => {
          setIsModalVisible(false);
          setSelectedStudent(null);
          setSeatInput('');
        }}
        okText={activeTabKey === '1' ? '确认分配' : '确认调整'}
        confirmLoading={activeTabKey === '2' && adjustPointsLoading}
      >
        <Tabs
          activeKey={activeTabKey}
          onChange={handleTabChange}
          items={[
            {
              key: '1',
              label: '分配座位',
              children: (
                <>
                  <p>为 {selectedStudent?.name} 分配座位{selectedStudent?.seatNumber ? `(当前座位: ${selectedStudent.seatNumber})` : ''}：</p>
                  <Input
                    placeholder={teacherMode ? '请输入座位号（如：A1、B2），留空表示清除座位' : '请输入座位号（如：A1、B2）'}
                    value={seatInput}
                    onChange={e => setSeatInput(e.target.value)}
                    onPressEnter={handleModalOk}
                    style={{ marginTop: '10px' }}
                  />
                </>
              )
            },
            {
              key: '2',
              label: '调整积分',
              forceRender: true,
              children: (
                <Form form={adjustPointsForm} layout="vertical" style={{ maxWidth: 500 }}>
                  <Form.Item name="operationType" label="操作类型" initialValue="add">
                    <Select>
                      <Select.Option value="add">增加积分</Select.Option>
                      <Select.Option value="deduct">扣除积分</Select.Option>
                    </Select>
                  </Form.Item>
                  <Form.Item
                    name="amount"
                    label="积分数量"
                    initialValue={10}
                    rules={[
                      { required: true, message: '请输入积分数量' },
                      { type: 'number', min: 1, message: '积分必须大于0' }
                    ]}
                  >
                    <InputNumber style={{ width: '100%' }} min={1} />
                  </Form.Item>
                  <Form.Item name="reason" label="原因">
                    <Input.TextArea placeholder="例如：课堂表现优异" />
                  </Form.Item>
                </Form>
              )
            }
          ]}
        />
      </Modal>
    </div>
  );
};

export default SeatingChart;
