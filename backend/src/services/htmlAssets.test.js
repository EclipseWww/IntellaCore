const test = require('node:test');
const assert = require('node:assert/strict');
const assets = require('./htmlAssets');

const pad = (head, length = 64) => Buffer.concat([head, Buffer.alloc(Math.max(0, length - head.length))]);
const ftyp = brand => pad(Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftyp' + brand, 'latin1')]));

test('按文件内容识别图片、视频、音频', () => {
    assert.equal(assets.detectType(pad(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).mime, 'image/png');
    assert.equal(assets.detectType(pad(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).mime, 'image/jpeg');
    assert.equal(assets.detectType(pad(Buffer.from('GIF89a'))).mime, 'image/gif');
    assert.equal(assets.detectType(pad(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1'))).mime, 'image/webp');
    assert.equal(assets.detectType(ftyp('isom')).mime, 'video/mp4');
    assert.equal(assets.detectType(ftyp('M4A ')).mime, 'audio/mp4');
    assert.equal(assets.detectType(pad(Buffer.from('ID3\x03', 'latin1'))).mime, 'audio/mpeg');
    assert.equal(assets.detectType(pad(Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from('....webm')]))).mime, 'video/webm');
});

test('不收 SVG、HTML、苹果 MOV 和过短的文件', () => {
    assert.equal(assets.detectType(pad(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">'))), null);
    assert.equal(assets.detectType(pad(Buffer.from('<!DOCTYPE html><script>'))), null);
    assert.equal(assets.detectType(ftyp('qt  ')), null);
    assert.equal(assets.detectType(Buffer.from('GIF8')), null);
    assert.equal(assets.detectType('not a buffer'), null);
});

test('素材名去掉特殊字符，扩展名与实际类型一致', () => {
    const jpeg = assets.detectType(pad(Buffer.from([0xff, 0xd8, 0xff, 0xe0])));
    assert.equal(assets.assetNameFor('我的 小猫.JPEG', jpeg), '我的-小猫.jpeg');
    assert.equal(assets.assetNameFor('cat.png', jpeg), 'cat.jpg');
    assert.equal(assets.assetNameFor('../../etc/pa"ss<w>d.jpg', jpeg), 'passwd.jpg');
    assert.equal(assets.assetNameFor('#?.jpg', jpeg), 'file.jpg');
    assert.equal(assets.assetNameFor('C:\\Users\\a\\photo.jpg', jpeg), 'photo.jpg');
});

test('重名时依次加编号', () => {
    assert.equal(assets.uniqueName('cat.png', ['dog.png']), 'cat.png');
    assert.equal(assets.uniqueName('cat.png', ['cat.png', 'cat-1.png']), 'cat-2.png');
});

test('按名字找素材时优先未删除的，否则用最近删除的', () => {
    const list = [
        { name: 'a.png', storedName: 'old', deleted: true, uploadedAt: new Date(1) },
        { name: 'a.png', storedName: 'newer', deleted: true, uploadedAt: new Date(2) }
    ];
    assert.equal(assets.findAssetByName(list, 'a.png').storedName, 'newer');
    list.push({ name: 'a.png', storedName: 'live', deleted: false, uploadedAt: new Date(0) });
    assert.equal(assets.findAssetByName(list, 'a.png').storedName, 'live');
    assert.equal(assets.findAssetByName(list, 'b.png'), null);
});

test('活动公共素材目录只接受 24 位十六进制 ID', () => {
    const dir = assets.activityDir('6b11286c98d0610c62bda896', '6b11286c98d0610c62bda897');
    assert.ok(dir.endsWith(require('path').join('html-assets', 'activity', '6b11286c98d0610c62bda896', '6b11286c98d0610c62bda897')));
    assert.throws(() => assets.activityDir('../../../../etc', '6b11286c98d0610c62bda897'));
    assert.throws(() => assets.activityDir('6b11286c98d0610c62bda896', 'aaaaaaaaaaaa'));
});
