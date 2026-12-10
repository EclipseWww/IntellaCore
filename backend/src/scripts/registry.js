/**
 * 可运行脚本配置
 * 定义管理员可以通过系统管理界面运行的脚本
 * 
 * 注意：脚本文件应放在同一目录下 (backend/src/scripts/)
 */

module.exports = [
    {
        id: 'fix-duplicate-activity-ids',
        name: '修复重复活动ID',
        description: '修复由于课时导入导致的重复活动ID问题，同时更新关联的提交记录',
        file: 'fixDuplicateActivityIds.js',
        dangerous: true,
        requiresConfirmation: true
    },
    {
        id: 'clean-orphaned-submissions',
        name: '清理孤立提交',
        description: '清理没有关联课时或活动的孤立提交记录',
        file: 'cleanOrphanedSubmissions.js',
        dangerous: true,
        requiresConfirmation: true
    },
    {
        id: 'clean-typing-records',
        name: '清理打字记录',
        description: '清理过期或异常的打字练习记录',
        file: 'cleanTypingRecords.js',
        dangerous: true,
        requiresConfirmation: true
    },
    {
        id: 'fix-negative-durations',
        name: '修复测验异常时间记录',
        description: '修复因前端时间错误导致的负数用时以及开始时间被篡改到未来的异常记录。脚本会根据创建时间恢复正确的开始时间。',
        file: 'fixNegativeDurations.js',
        dangerous: true,
        requiresConfirmation: true
    },
    {
        id: 'round-legacy-points',
        name: '修正积分小数尾数',
        description: '将历史遗留的积分余额与积分明细中超过两位小数的数值（如 7.000000000000001）修正为两位小数。可重复执行，已正常的记录不受影响。',
        file: 'roundLegacyPoints.js',
        dangerous: true,
        requiresConfirmation: true
    },
    {
        id: 'unify-lesson-activities',
        name: '统一课时活动',
        description: '把旧的“视频”“讨论”活动转为“阅读”；把流程图、表格、HTML、填空、Python 设置里的说明移到统一的“活动说明”；把旧的活动描述移到“AI提示词”。学生看到的内容不变。可重复执行，已统一的课时不受影响。',
        file: 'unifyLessonActivities.js',
        dangerous: true,
        requiresConfirmation: true
    },
    {
        id: 'clean-duplicate-spreadsheet-drafts',
        name: '清理重复的表格草稿并同步唯一索引',
        description: '旧版学生课时页可能为同一学生同一表格活动建出两条记录。此脚本会删除多出来、学生从未保存过的空草稿（已保存、已提交、已批改的记录全部保留），并同步（学生、课时、活动）唯一索引。可重复执行。',
        file: 'cleanDuplicateSpreadsheetDrafts.js',
        dangerous: true,
        requiresConfirmation: true
    },
    {
        id: 'clean-html-assets',
        name: '清理网页素材',
        description: '删除没人再用的网页图片、视频、音频：账号已删除的用户的网页及素材，删除后提交的作业也不再引用的素材，课时或活动已删除且没有网页引用的公共素材，以及磁盘上没有记录的文件。提交的作业引用的素材全部保留。可重复执行。',
        file: 'cleanHtmlAssets.js',
        dangerous: true,
        requiresConfirmation: true
    }
];
