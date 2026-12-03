import api, { API_BASE_URL } from './api';

// Create a new HTML project
export const createProject = async (data = {}) => {
    const response = await api.post('/html-projects', data);
    return response.data;
};

// Get all projects for current user
export const getProjects = async () => {
    const response = await api.get('/html-projects');
    return response.data;
};

// Get a single project by ID
export const getProject = async (id) => {
    const response = await api.get(`/html-projects/${id}`);
    return response.data;
};

// Update a project
export const updateProject = async (id, data) => {
    const response = await api.put(`/html-projects/${id}`, data);
    return response.data;
};

// Delete a project
export const deleteProject = async (id) => {
    const response = await api.delete(`/html-projects/${id}`);
    return response.data;
};

// Publish a project：scope 为发布范围 class / grade / all
export const publishProject = async (id, scope) => {
    const response = await api.put(`/html-projects/${id}/publish`, { scope });
    return response.data;
};

// 修改已发布作品的可见范围
export const changePublishScope = async (id, scope) => {
    const response = await api.put(`/html-projects/${id}/publish-scope`, { scope });
    return response.data;
};

// Unpublish a project
export const unpublishProject = async (id) => {
    const response = await api.put(`/html-projects/${id}/unpublish`);
    return response.data;
};

// Get all published projects (public)
export const getPublishedProjects = async (page = 1, limit = 20) => {
    const response = await api.get(`/html-projects/published?page=${page}&limit=${limit}`);
    return response.data;
};

// View a published project (public)
export const viewPublishedProject = async (id) => {
    const response = await api.get(`/html-projects/published/${id}`);
    return response.data;
};

// Link project to assignment
export const linkAssignment = async (id, assignmentData) => {
    const response = await api.put(`/html-projects/${id}/link-assignment`, assignmentData);
    return response.data;
};

// 课时页面中的 HTML 活动：当前学生在该活动里的网页（没有时 data 为 null）
export const getActivityProject = async (lessonId, activityId) => {
    const response = await api.get(`/html-projects/activity/${lessonId}/${activityId}`);
    return response.data;
};

// 课时页面中的 HTML 活动：保存代码（第一次保存时创建网页并关联到该活动）
// baseRevision：编辑开始时的版本号，服务器上的网页已被别处修改时返回 409
export const saveActivityProject = async (lessonId, activityId, code, baseRevision) => {
    const response = await api.put(`/html-projects/activity/${lessonId}/${activityId}`, { code, baseRevision });
    return response.data;
};

// 网页素材（图片、视频、音频）
export const listAssets = async (projectId) => {
    const response = await api.get(`/html-projects/${projectId}/assets`);
    return response.data;
};

const postFile = async (url, file, onProgress) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post(url, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 5 * 60 * 1000,
        onUploadProgress: onProgress
            ? event => event.total && onProgress(Math.round((event.loaded * 100) / event.total))
            : undefined
    });
    return response.data;
};

export const uploadAsset = (projectId, file, onProgress) => postFile(`/html-projects/${projectId}/assets`, file, onProgress);

export const deleteAsset = async (projectId, name) => {
    const response = await api.delete(`/html-projects/${projectId}/assets/${encodeURIComponent(name)}`);
    return response.data;
};

/** 网页素材所在的地址（预览时作为 <base>，网页里写素材名即可引用） */
export const assetBaseUrl = projectId => `${API_BASE_URL || window.location.origin}/api/html-projects/${projectId}/files/`;

// 教师给 HTML 活动上传的公共素材：显示在该活动每个学生的素材库中，计入学生的素材额度
const activityAssetPath = (lessonId, activityId) => `/html-projects/activity/${lessonId}/${activityId}/assets`;
export const listActivityAssets = async (lessonId, activityId) => {
    const response = await api.get(activityAssetPath(lessonId, activityId));
    return response.data;
};
export const uploadActivityAsset = (lessonId, activityId, file, onProgress) => postFile(activityAssetPath(lessonId, activityId), file, onProgress);
export const deleteActivityAsset = async (lessonId, activityId, name) => {
    const response = await api.delete(`${activityAssetPath(lessonId, activityId)}/${encodeURIComponent(name)}`);
    return response.data;
};
/** 活动公共素材的地址（学生还没保存网页时，预览用它作为 <base>） */
export const activityAssetBaseUrl = (lessonId, activityId) => `${API_BASE_URL || window.location.origin}/api/html-projects/activity-files/${lessonId}/${activityId}/`;

// Teacher: Get projects by lesson/activity
export const getProjectsByLesson = async (lessonId, activityId) => {
    const response = await api.get(`/html-projects/assignment/${lessonId}/${activityId}`);
    return response.data;
};

// Teacher: Delete student project (reuses deleteProject but with teacher auth)
export const teacherDeleteProject = async (projectId) => {
    const response = await api.delete(`/html-projects/${projectId}`);
    return response.data;
};

// Teacher: Unpublish student project
export const teacherUnpublishProject = async (projectId) => {
    const response = await api.put(`/html-projects/${projectId}/unpublish`);
    return response.data;
};

// Teacher: Publish student project (no points/quota)
export const teacherPublishProject = async (projectId, scope) => {
    const response = await api.put(`/html-projects/${projectId}/teacher-publish`, { scope });
    return response.data;
};

export default {
    createProject,
    getProjects,
    getProject,
    updateProject,
    deleteProject,
    publishProject,
    unpublishProject,
    changePublishScope,
    getPublishedProjects,
    viewPublishedProject,
    linkAssignment,
    getActivityProject,
    saveActivityProject,
    listAssets,
    uploadAsset,
    deleteAsset,
    assetBaseUrl,
    listActivityAssets,
    uploadActivityAsset,
    deleteActivityAsset,
    activityAssetBaseUrl,
    getProjectsByLesson,
    teacherDeleteProject,
    teacherUnpublishProject,
    teacherPublishProject
};
