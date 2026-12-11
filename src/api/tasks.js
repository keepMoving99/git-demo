export function createTaskApi(request) {
  return {
    listTasks: () => request('/api/tasks'),
    createTask: (task) => request('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(task),
    }),
    updateTask: (id, task) => request('/api/tasks/' + id, {
      method: 'PUT',
      body: JSON.stringify(task),
    }),
    updateCompletion: (id, completed) => request('/api/tasks/' + id + '/completion', {
      method: 'PATCH',
      body: JSON.stringify({ completed }),
    }),
    skipTask: (id) => request('/api/tasks/' + id + '/skip', { method: 'POST' }),
    deleteTask: (id) => request('/api/tasks/' + id, { method: 'DELETE' }),
    listDueReminders: () => request('/api/tasks/reminders/due'),
    markReminderDelivered: (id) => request('/api/tasks/' + id + '/reminder-delivered', { method: 'POST' }),
  }
}
