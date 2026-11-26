(function (window, $) {
  'use strict';

  var CP = window.CP;

  function resourceItem(resource, status) {
    return $('<li>').append(
      $('<a>', { href: '/resources/' + encodeURIComponent(resource.id), text: resource.name }),
      $('<span>').text(' - ' + status)
    );
  }

  function loadDashboard() {
    var $message = $('#resource-message');
    var $recommendations = $('#recommendations');
    var $directory = $('#dashboard-resources');
    var $available = $('#available-resources');

    return CP.api.get('/api/dashboard').then(function (data) {
      var resources = data.resources;
      $.each(resources, function (index, resource) {
        var label = resource.label || 'Unknown';
        $directory.append(resourceItem(resource, label));
        if (resource.status === 'available' || resource.status === 'open') {
          $available.append(resourceItem(resource, label));
        }
      });

      $message.text(resources.length ? '' : 'No campus resources found.');
      if ($available.children().length) {
        $recommendations.text('');
      } else {
        $recommendations.text(resources.some(function (resource) { return resource.status; })
          ? 'No resources are currently reported as available.'
          : 'No recent reports are available.');
      }
    }).catch(function () {
      $message.text('Could not load campus resources. Refresh to try again.');
      $recommendations.text('Live status is unavailable.');
    });
  }

  function loadLeaderboard() {
    var $message = $('#leaderboard-message');
    var $list = $('#leaderboard');

    return CP.api.get('/api/leaderboard').then(function (data) {
      $.each(data.contributors, function (index, contributor) {
        var count = contributor.confirmedReports;
        $list.append($('<li>').text(
          contributor.name + ' - ' + count + ' confirmed ' + (count === 1 ? 'report' : 'reports')
        ));
      });
      $message.text(data.contributors.length ? '' : 'No confirmed reports yet.');
    }).catch(function () {
      $message.text('Could not load the leaderboard.');
    });
  }

  $(function () {
    loadDashboard();
    loadLeaderboard();
  });
}(window, window.jQuery));
