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
    const { resources: entries } = await getJson('/api/dashboard');
    for (const resource of entries) {
      const label = resource.label || 'No recent reports';
      directory.append(resourceItem(resource, label));
      if (['available', 'open'].includes(resource.status)) {
        availableList.append(resourceItem(resource, label));
      }
    }

    message.textContent = entries.length ? '' : 'No campus resources found.';
    if (availableList.childElementCount) {
      recommendations.textContent = '';
    } else {
      recommendations.textContent = entries.some(({ status }) => status)
        ? 'No resources are currently reported as available.'
        : 'No recent reports are available.';
    }
  } catch (error) {
    message.textContent = 'Could not load campus resources. Refresh to try again.';
    recommendations.textContent = 'Live status is unavailable.';
  }
}

async function loadLeaderboard() {
  const message = document.querySelector('#leaderboard-message');
  const list = document.querySelector('#leaderboard');
  try {
    const { contributors } = await getJson('/api/leaderboard');
    for (const contributor of contributors) {
      const item = document.createElement('li');
      const count = contributor.confirmedReports;
      item.textContent = contributor.name + ' - ' + count + ' confirmed ' + (count === 1 ? 'report' : 'reports');
      list.append(item);
    }
    message.textContent = contributors.length ? '' : 'No confirmed reports yet.';
  } catch (error) {
    message.textContent = 'Could not load the leaderboard.';
  }
}

loadDashboard();
loadLeaderboard();
