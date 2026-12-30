import { fetchAPI } from './api';

function listFrom(response) {
  return Array.isArray(response?.data) ? response.data : [];
}

export async function getAdminUsers(search = '') {
  const params = new URLSearchParams({ search: search.trim(), limit: '100' });
  return listFrom(await fetchAPI(`/admin/users?${params.toString()}`));
}

export async function banAdminUser(userId) {
  return fetchAPI(`/admin/users/${encodeURIComponent(userId)}/ban`, {
    method: 'PATCH',
  });
}

export async function getAdminPosts(search = '') {
  const params = new URLSearchParams({ search: search.trim(), limit: '100' });
  return listFrom(await fetchAPI(`/admin/posts?${params.toString()}`));
}

export async function deleteAdminPost(postId) {
  return fetchAPI(`/admin/posts/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
  });
}
