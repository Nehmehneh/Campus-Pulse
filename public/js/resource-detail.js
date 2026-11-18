/**
 * resource-detail.js - resource detail page (/resources/:id).
 *
 * Three independent API calls (all with the Fetch API):
 *   GET /api/resources/:id           Member 1 - the resource itself
 *   GET /api/resources/:id/status    Member 3 - current estimated status
 *   GET /api/resources/:id/reports   Member 2 - recent valid reports
 * The status is displayed exactly as Member 3's API returns it - it is never
 * calculated here. If the status or report call fails, is missing, or returns
 * nothing, that part of the page shows "Unknown" / an empty message and the rest
 * of the page keeps working.
 */
(function (window, $) {
  'use strict';

  var CP = window.CP;

  function settle(promise) {
    return promise.then(function (value) { return { ok: true, value: value }; },
      function (error) { return { ok: false, error: error }; });
  }

  function isMissing(error) {
    return error && (error.status === 404 || error.status === 501);
  }

  $(function () {
    var match = window.location.pathname.match(/^\/resources\/(\d+)\/?$/);
    var $content = $('#detail-content');
    var $state = $('#detail-state');
    if (!match) {
      $state.empty().append(CP.ui.alert('error', 'This resource address is not valid.'));
      return;
    }
    var id = match[1];

    /* ---- resource information (Member 1) ---- */
    function renderResource(resource, user) {
      document.title = resource.name + ' – Campus Pulse';
      $('#resource-name').text(resource.name);
      $('#resource-category')
        .attr('class', 'badge ' + CP.format.categoryClass(resource.category))
        .text(CP.format.categoryLabel(resource.category));
      $('#resource-inactive').toggleClass('is-hidden', resource.isActive);
      $('#info-building').text(resource.building);
      $('#info-location').text(resource.location);
      $('#info-hours').text(resource.openingHours || 'Not listed');
      $('#info-capacity').text(resource.capacity === null ? 'Not listed' : String(resource.capacity));
      $('#info-description').text(resource.description || 'No description has been added yet.');

      if (user && user.role === 'admin') {
        $('#admin-link').attr('href', '/admin/resources?edit=' + encodeURIComponent(resource.id)).removeClass('is-hidden');
      }
    }

    /* ---- status (Member 3) ---- */
    function renderStatus(result) {
      var $box = $('#status-box').empty();
      var data = result.ok ? result.value : null;
      var info = CP.status.describe(data && data.status, data && data.label);
      var note = '';

      if (!result.ok) {
        note = isMissing(result.error)
          ? 'Status information is not available yet.'
          : 'The current status could not be loaded.';
      } else if (info.label === 'Unknown') {
        note = 'There are no recent reports for this resource.';
      }

      $box.append($('<span>', { 'class': 'status-pill ' + info.css, text: info.label }));
      if (result.ok && info.label !== 'Unknown') {
        var details = [];
        if (data.updatedAt) details.push('Updated ' + CP.format.timeAgo(data.updatedAt));
        if (typeof data.basedOnReports === 'number') details.push('based on ' + data.basedOnReports + (data.basedOnReports === 1 ? ' report' : ' reports'));
        if (details.length) $box.append($('<p>', { 'class': 'muted', text: details.join(' · ') }));
      }
      if (note) $box.append($('<p>', { 'class': 'muted', text: note }));
      if (data && data.placeholder) $box.append($('<span>', { 'class': 'badge badge-sample', text: 'Sample data' }));
    }

    /* ---- reports (Member 2) ---- */
    function renderReport(report) {
      var info = CP.status.describe(report.status || report.reportedStatus, null);
      var $head = $('<div>', { 'class': 'report-head' }).append(
        $('<span>').append($('<span>', { 'class': 'status-pill ' + info.css, text: info.label })),
        $('<span>', { title: CP.format.dateTime(report.createdAt), text: (report.reporterName ? report.reporterName + ' · ' : '') + CP.format.timeAgo(report.createdAt) })
      );
      var $item = $('<li>', { 'class': 'report-item' }).append($head);
      if (report.comment) $item.append($('<p>', { 'class': 'report-comment', text: report.comment }));
      if (typeof report.confirmations === 'number' || typeof report.disputes === 'number') {
        $item.append($('<p>', { 'class': 'report-votes', text: (report.confirmations || 0) + ' confirmed · ' + (report.disputes || 0) + ' disputed' }));
      }
      return $item;
    }

    function renderReports(result) {
      var $box = $('#reports-box').empty();
      if (!result.ok) {
        $box.append($('<p>', { 'class': 'muted', text: isMissing(result.error)
          ? 'Report history is not available yet.'
          : 'Recent reports could not be loaded.' }));
        return;
      }
      var reports = $.isArray(result.value && result.value.reports) ? result.value.reports : [];
      if (result.value && result.value.placeholder) {
        $box.append($('<span>', { 'class': 'badge badge-sample', text: 'Sample data' }));
      }
      if (reports.length === 0) {
        $box.append($('<p>', { 'class': 'muted', text: 'No recent reports for this resource yet.' }));
        return;
      }
      var $list = $('<ul>', { 'class': 'report-list' });
      $.each(reports.slice(0, 10), function (index, report) { $list.append(renderReport(report)); });
      $box.append($list);
    }

    function loadLive() {
      $('#status-box, #reports-box').empty().append(CP.ui.loading('Loading...'));
      return Promise.all([
        settle(CP.api.get('/api/resources/' + id + '/status')),
        settle(CP.api.get('/api/resources/' + id + '/reports'))
      ]).then(function (results) {
        renderStatus(results[0]);
        renderReports(results[1]);
      });
    }

    /* ---- start ---- */
    $state.empty().append(CP.ui.loading('Loading resource...'));
    Promise.all([
      CP.api.get('/api/resources/' + id).then(function (data) { return { ok: true, value: data.resource }; },
        function (error) { return { ok: false, error: error }; }),
      CP.whenReady
    ]).then(function (parts) {
      var result = parts[0];
      if (!result.ok) {
        var notFound = result.error.status === 404;
        $state.empty().append(
          $('<div>', { 'class': notFound ? 'empty-state' : 'error-state', role: notFound ? null : 'alert' }).append(
            $('<h2>', { text: notFound ? 'Resource not found' : 'Resource could not be loaded' }),
            $('<p>', { text: notFound ? 'It may have been removed or deactivated.' : result.error.message }),
            $('<a>', { 'class': 'btn', href: '/resources', text: 'Back to all resources' })
          )
        );
        return null;
      }
      $state.empty();
      renderResource(result.value, parts[1]);
      $content.removeClass('is-hidden');
      return loadLive();
    });

    $('#reload-live').on('click', loadLive);
  });
}(window, window.jQuery));
