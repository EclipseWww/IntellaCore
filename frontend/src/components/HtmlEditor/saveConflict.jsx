import { Modal } from 'antd';

/** 保存时服务器返回 409：网页已在别的窗口或电脑上修改过 */
export const isRevisionConflict = error =>
    error?.response?.status === 409 && error.response.data?.code === 'REVISION_CONFLICT';

/** 409 响应里带回的服务器最新网页（code、revision） */
export const conflictLatest = error => error?.response?.data?.data || null;

/** 已经处理（弹过窗）的保存错误，编辑器不再提示“保存失败” */
export const handledError = () => Object.assign(new Error('已处理的保存冲突'), { handled: true });

let asking = null;

/**
 * 询问学生怎么处理冲突：'reload' 载入最新版本，'overwrite' 用当前编辑器里的代码覆盖。
 * 自动保存可能连续触发，同一时间只弹一个窗，其余调用拿到同一个结果。
 */
export function askConflictResolution() {
    if (asking) return asking;
    asking = new Promise(resolve => {
        Modal.confirm({
            title: '网页在别处被修改过',
            width: 460,
            content: (
                <div>
                    <p>这个网页已经在别的窗口或电脑上保存过新的内容。</p>
                    <p style={{ marginBottom: 0 }}>“载入最新版本”会放弃这里还没保存的修改；“用这里的覆盖”会替换掉别处保存的内容。</p>
                </div>
            ),
            okText: '载入最新版本',
            cancelText: '用这里的覆盖',
            closable: false,
            keyboard: false,
            maskClosable: false,
            onOk: () => resolve('reload'),
            onCancel: () => resolve('overwrite')
        });
    }).finally(() => { asking = null; });
    return asking;
}
