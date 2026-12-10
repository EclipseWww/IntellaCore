import React, { useState, useEffect } from 'react';
import { Button, Spin, Alert, Typography, Select, Empty } from 'antd';
import { FormOutlined, CalendarOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { classAPI } from '../../services/api';
import usePageTitle from '../../hooks/usePageTitle';
import ClassDailyScoresComponent from '../../pages/teacher/ClassDailyScores';
import StudentDailyScoreComponent from '../../pages/teacher/StudentDailyScore';
import StudentLearningPanel from '../../pages/teacher/StudentLearningPanel';
import { formatClassName, classGroupKey, classGroupLabel, compareClassGroupKeys, compareClasses } from '../../utils/className';

const { Text } = Typography;
const { Option } = Select;

const LearningStatsManagement = () => {
  usePageTitle('学习统计');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [classes, setClasses] = useState({});
  const [selectedClass, setSelectedClass] = useState(null);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [selectedGrade, setSelectedGrade] = useState(null);
  const navigate = useNavigate();
  const [selectedSemester, setSelectedSemester] = useState(null);
  const [semesterOptions, setSemesterOptions] = useState([]);

  // 计算当前学年和学期
  const getCurrentSemester = () => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1; // 月份从0开始计数

    // 判断当前学期
    // 8-次年1月是第一学期，2-7月是第二学期
    let academicYear, semester;

    if (currentMonth >= 8) {
      // 8-12月，当前学年的第一学期
      academicYear = `${currentYear}-${currentYear + 1}`;
      semester = 1;
    } else if (currentMonth >= 2 && currentMonth <= 7) {
      // 2-7月，上一学年的第二学期
      academicYear = `${currentYear - 1}-${currentYear}`;
      semester = 2;
    } else {
      // 1月，上一学年的第一学期
      academicYear = `${currentYear - 1}-${currentYear}`;
      semester = 1;
    }

    return {
      label: `${academicYear} 学年 第${semester}学期`,
      value: `${academicYear}-${semester}`,
      academicYear,
      semester
    };
  };

  // 生成过去几年的学期选项
  const generateSemesterOptions = () => {
    const current = getCurrentSemester();
    const options = [current];

    // 生成过去的4个学期选项（共5个选项）
    const [startYear, endYear] = current.academicYear.split('-').map(Number);
    let year1 = startYear;
    let year2 = endYear;
    let sem = current.semester;

    for (let i = 0; i < 4; i++) {
      // 计算上一个学期
      if (sem === 1) {
        sem = 2;
        year1 = year1 - 1;
        year2 = year2 - 1;
      } else {
        sem = 1;
      }

      const academicYear = `${year1}-${year2}`;
      options.push({
        label: `${academicYear} 学年 第${sem}学期`,
        value: `${academicYear}-${sem}`,
        academicYear,
        semester: sem
      });
    }

    return options;
  };

  useEffect(() => {
    // 生成学期选项并设置默认选中当前学期
    const options = generateSemesterOptions();
    setSemesterOptions(options);
    setSelectedSemester(options[0].value);

    // 初始化选项后立即获取班级数据
    const fetchInitialData = async () => {
      if (options.length > 0) {
        await fetchClasses(options[0].value);
      }
    };

    fetchInitialData();
  }, []);

  const fetchClasses = async (semester = selectedSemester) => {
    if (!semester) return;

    setLoading(true);
    try {
      // 请求时添加学期参数
      const response = await classAPI.getTeacherClasses({ semester });
      if (response.success) {
        // 过滤掉已归档班级
        const activeClasses = response.data.filter(cls => cls.status !== 'archived');
        
        // 按年级分组班级
        const groupedClasses = activeClasses.reduce((acc, cls) => {
          const grade = classGroupKey(cls); // 社团/选修单独一组
          if (!acc[grade]) {
            acc[grade] = [];
          }
          acc[grade].push(cls);
          return acc;
        }, {});
        
        // 对每个年级内的班级进行排序（按班级名称/号码升序）
        Object.keys(groupedClasses).forEach(grade => {
          groupedClasses[grade].sort(compareClasses);
        });
        
        setClasses(groupedClasses);
        setError(null);

        // 如果有班级数据，默认选中第一个年级和第一个班级
        const grades = Object.keys(groupedClasses).sort(compareClassGroupKeys);
        if (grades.length > 0) {
          const firstGrade = grades[0];
          setSelectedGrade(firstGrade);
          const firstClass = groupedClasses[firstGrade][0];
          if (firstClass) {
            setSelectedClass(firstClass._id);
          }
        } else {
          setSelectedClass(null);
        }
      }
    } catch (err) {
      console.error('获取班级列表失败:', err);
      setError('获取班级列表失败，请稍后再试');
    } finally {
      setLoading(false);
    }
  };

  // 当前选择的班级
  const currentClass = Object.values(classes).flat().find(c => c._id === selectedClass);

  const handleClassChange = (classId) => {
    setSelectedClass(classId);
    setSelectedStudent(null);
  };

  const handleSemesterChange = (value) => {
    setSelectedSemester(value);
    setSelectedStudent(null);
    setSelectedGrade(null);
    fetchClasses(value);
  };

  return (
    <div className="learning-stats-management">
      {/* 顶部选择区域 */}
      <div style={{ padding: '8px 4px', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', rowGap: 12 }}>
          <div style={{ marginRight: 40 }}>
            <Text strong style={{ marginRight: 8 }}>年级</Text>
            <Select
              style={{ width: 120, marginRight: 16 }}
              placeholder="请选择年级"
              value={selectedGrade}
              onChange={(grade) => {
                setSelectedGrade(grade);
                // 选择该年级第一个班级
                const gradeClasses = classes[grade] || [];
                if (gradeClasses.length > 0) {
                  handleClassChange(gradeClasses[0]._id);
                }
              }}
              disabled={loading || Object.keys(classes).length === 0}
            >
              {Object.keys(classes).sort(compareClassGroupKeys).map(grade => (
                <Option key={grade} value={grade}>{classGroupLabel(grade)}</Option>
              ))}
            </Select>
            <Text strong style={{ marginRight: 8 }}>班级</Text>
            <Select
              style={{ width: 150 }}
              placeholder="请选择班级"
              value={selectedClass}
              onChange={handleClassChange}
              disabled={loading || !selectedGrade || (classes[selectedGrade] || []).length === 0}
            >
              {(classes[selectedGrade] || []).map(cls => (
                <Option key={cls._id} value={cls._id}>{formatClassName(cls)}</Option>
              ))}
            </Select>
          </div>

          <div style={{ marginLeft: 'auto' }}>
            <Text strong style={{ marginRight: 8 }}>
              <CalendarOutlined /> 学期
            </Text>
            <Select
              style={{ width: 240 }}
              placeholder="请选择学期"
              value={selectedSemester}
              onChange={handleSemesterChange}
              disabled={loading}
            >
              {semesterOptions.map(option => (
                <Option key={option.value} value={option.value}>{option.label}</Option>
              ))}
            </Select>
            <Button
              icon={<FormOutlined />}
              onClick={() => navigate('/teacher/exam-config')}
              style={{ marginLeft: 16 }}
            >
              考试成绩导出
            </Button>
          </div>
        </div>
      </div>

      {/* 加载和错误状态 */}
      {loading && (
        <div style={{ textAlign: 'center', margin: '40px 0' }}>
          <Spin size="large" />
        </div>
      )}

      {error && (
        <Alert
          message="加载失败"
          description={error}
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      {/* 内容展示区域 */}
      {!loading && !error && (
        <div style={{ minHeight: 500 }}>
          {!selectedClass ? (
            <Empty description="没有任教的班级" style={{ marginTop: 80 }} />
          ) : (
            <>
              <div style={{ display: selectedStudent ? 'none' : undefined }}>
                <ClassDailyScoresComponent
                  classId={selectedClass}
                  className={currentClass ? formatClassName(currentClass) : ''}
                  semester={selectedSemester}
                  onViewStudent={setSelectedStudent}
                />
              </div>
              {selectedStudent && (
                <>
                  <StudentDailyScoreComponent
                    studentId={selectedStudent}
                    classId={selectedClass}
                    semester={selectedSemester}
                    onGoBack={() => setSelectedStudent(null)}
                    onPrevStudent={setSelectedStudent}
                    onNextStudent={setSelectedStudent}
                  />
                  <StudentLearningPanel studentId={selectedStudent} semester={selectedSemester} />
                </>
              )}
            </>
          )}
        </div>
      )}

    </div>
  );
};

export default LearningStatsManagement; 