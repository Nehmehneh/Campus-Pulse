(function (window, $) {
  'use strict';
  var CP = window.CP;
  var colors = { favorable: 'summary-favorable', mixed: 'summary-mixed', unfavorable: 'summary-unfavorable', unknown: 'summary-unknown' };

  function resourceItem(resource, status) {
    return $('<li>').append($('<a>', { href: '/resources/' + encodeURIComponent(resource.id), text: resource.name }), $('<span>').text(' — ' + status));
  }

  function renderOverview(data) {
    var resources = data.resources || [];
    $('#active-resource-count').text(data.stats.activeResources);
    $('#active-report-count').text(data.stats.activeReports);
    $('#recent-resource-count').text(data.stats.recentlyObserved);
    var $summary = $('#condition-summary').empty();
    var labels = { favorable: 'Favorable', mixed: 'Mixed', unfavorable: 'Unfavorable', unknown: 'Unknown' };
    Object.keys(labels).forEach(function (key) {
      var count = data.summaries[key] || 0;
      var percent = resources.length ? Math.round(count * 100 / resources.length) : 0;
      $summary.append($('<div>', { 'class': 'summary-row' }).append(
        $('<span>', { 'class': 'summary-label', text: labels[key] }),
        $('<div>', { 'class': 'summary-track', role: 'img', 'aria-label': labels[key] + ': ' + count + ' resources' })
          .append($('<span>', { 'class': 'summary-fill ' + colors[key] }).css('width', percent + '%')),
        $('<strong>', { text: count })
      ));
    });
    var $directory = $('#dashboard-resources').empty();
    var $available = $('#available-resources').empty();
    resources.forEach(function (resource) {
      var label = resource.label || 'Unknown';
      $directory.append(resourceItem(resource, label));
      if (['quiet', 'available', 'open'].includes(resource.status)) $available.append(resourceItem(resource, label));
    });
    $('#resource-message').text(resources.length ? '' : 'No campus resources found.');
    $('#recommendations').text($available.children().length ? '' : (data.stats.activeReports ? 'No resources currently have a favorable reported condition.' : 'No recent reports are available.'));
    $('#dashboard-updated').text('Updated ' + new Date().toLocaleTimeString() + '. New observations appear automatically.');
  }

  function loadDashboard() {
    $('#dashboard-refresh').prop('disabled', true).text('Updating…');
    return CP.api.get('/api/dashboard').then(renderOverview).catch(function () {
      $('#resource-message').text('Could not load campus resources.');
      $('#dashboard-updated').text('Dashboard refresh failed. Check your connection and try again.');
    }).then(function () { $('#dashboard-refresh').prop('disabled', false).text('Refresh now'); });
  }

  function loadLeaderboard() {
    return CP.api.get('/api/leaderboard').then(function (data) {
      var $list = $('#leaderboard').empty();
      (data.contributors || []).forEach(function (contributor) {
        var points = contributor.totalPoints;
        var count = contributor.confirmedReports;
        var $item = $('<li>', { 'class': 'leaderboard-item' + (contributor.isYou ? ' is-you' : '') }).append(
          $('<span>', { 'class': 'leaderboard-rank', text: '#' + contributor.rank }),
          $('<span>', { 'class': 'leaderboard-name', text: contributor.name + (contributor.isYou ? ' (you)' : '') }),
          $('<span>', { 'class': 'leaderboard-points', text: points + (points === 1 ? ' point' : ' points') }),
          $('<span>', { 'class': 'leaderboard-detail muted', text: count + ' confirmed ' + (count === 1 ? 'report' : 'reports') })
        );
        $list.append($item);
      });
      $('#leaderboard-message').text((data.contributors || []).length ? '' : 'No contributors yet. Submit a report to be the first.');
    }).catch(function () { $('#leaderboard-message').text('Could not load the leaderboard.'); });
  }

  $(function () {
    $('#dashboard-refresh').on('click', loadDashboard);
    loadDashboard();
    loadLeaderboard();
    window.setInterval(loadDashboard, 60000);
  });
}(window, window.jQuery));
