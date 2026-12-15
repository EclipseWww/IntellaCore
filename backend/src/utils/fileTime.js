/**
 * 文件时间。Windows 上 Docker 挂载的目录没有创建时间（birthtime 为 0，显示成 1970 年），
 * 这时改用修改时间；备份文件名里带有生成时间，优先用文件名里的时间。
 */

function fileCreatedAt(stats) {
    if (!stats) return null;
    return stats.birthtimeMs > 0 ? stats.birthtime : stats.mtime;
}

// backup-2026-12-15T00-08-36.880Z.zip、auto-backup-2026-12-10T19-00-00.148Z.zip
const NAME_TIME = /(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})(\.\d+)?Z/;

function backupCreatedAt(fileName, stats) {
    const match = NAME_TIME.exec(String(fileName || ''));
    if (match) {
        const date = new Date(`${match[1]}T${match[2]}:${match[3]}:${match[4]}${match[5] || ''}Z`);
        if (!Number.isNaN(date.getTime())) return date;
    }
    return fileCreatedAt(stats);
}

module.exports = { fileCreatedAt, backupCreatedAt };
