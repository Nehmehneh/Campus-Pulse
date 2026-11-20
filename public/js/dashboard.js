'use strict';

async function getJson(path) {
  const response = await fetch(path, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Request failed: ' + response.status);
  return response.json();
}

function resourceItem(resource, status) {
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.href = '/resources/' + encodeURIComponent(resource.id);
  link.textContent = resource.name;
  item.append(link, ' — ' + status);
  return item;
}

async function loadDashboard() {
  const message = document.querySelector('#resource-message');
  const recommendations = document.querySelector('#recommendations');
  const directory = document.querySelector('#dashboard-resources');
  const availableList = document.querySelector('#available-resources');
  try {
    const { resources } = await getJson('/api/resources');
    const entries = await Promise.all(resources.map(async (resource) => {
      const data = await getJson('/api/resources/' + encodeURIComponent(resource.id) + '/status')
        .catch(() => null);
      return { resource, status: data && !data.placeholder && data.status ? data : null };
    }));

    for (const { resource, status } of entries) {
      const label = status ? (status.label || status.status.replaceAll('_', ' ')) : 'Status unavailable';
      directory.append(resourceItem(resource, label));
      if (status && ['available', 'open'].includes(status.status)) {
        availableList.append(resourceItem(resource, label));
      }
    }

    message.textContent = entries.length ? '' : 'No campus resources found.';
    if (availableList.childElementCount) {
      recommendations.textContent = '';
    } else {
      recommendations.textContent = entries.some(({ status }) => status)
        ? 'No resources are currently reported as available.'
        : 'Live status is unavailable.';
    }
  } catch (error) {
    message.textContent = 'Could not load campus resources. Refresh to try again.';
    recommendations.textContent = 'Live status is unavailable.';
  }
}

loadDashboard();
