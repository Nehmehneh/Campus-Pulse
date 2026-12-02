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
  var CONDITIONS = {
    study_area: ['quiet', 'busy', 'crowded', 'closed'],
    computer_lab: ['available', 'busy', 'limited', 'unavailable'],
    printer: ['available', 'out_of_order'],
    cafeteria: ['open', 'busy', 'closed']
  };
  var currentUser = null;
  var resource = null;
  var reportOffset = 0;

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
      var info = CP.status.describe(report.condition || report.status || report.reportedStatus, null);
      var $head = $('<div>', { 'class': 'report-head' }).append(
        $('<span>').append($('<span>', { 'class': 'status-pill ' + info.css, text: info.label })),
        $('<span>', { title: CP.format.dateTime(report.createdAt), text: (report.reporterName ? report.reporterName + ' · ' : '') + CP.format.timeAgo(report.createdAt) })
      );
      var $item = $('<li>', { 'class': 'report-item' }).append($head);
      var ageMinutes = Math.max(0, (Date.now() - new Date(report.createdAt).getTime()) / 60000);
      if (!(Number.isFinite(ageMinutes) && ageMinutes < 120)) {
        $item.append($('<span>', { 'class': 'badge badge-inactive report-expired', text: 'Expired · retained in history' }));
      }
      if (report.isHidden && currentUser && currentUser.role === 'admin') {
        $item.append($('<span>', { 'class': 'badge badge-inactive', text: 'Hidden from students' }));
      }
      if (report.comment) $item.append($('<p>', { 'class': 'report-comment', text: report.comment }));
      if (typeof report.confirmations === 'number' || typeof report.disputes === 'number') {
        $item.append($('<p>', { 'class': 'report-votes', text: (report.confirmations || 0) + ' confirmed · ' + (report.disputes || 0) + ' disputed' }));
      }
      if (currentUser) {
        var $actions = $('<div>', { 'class': 'btn-row report-actions' });
        if (Number(report.reporterId) !== Number(currentUser.id)) {
          [['confirm', 'Confirm'], ['dispute', 'Dispute']].forEach(function (pair) {
            var chosen = report.myVote === pair[0];
            $actions.append($('<button>', { type: 'button', 'class': 'btn btn-small report-vote', 'data-report-id': report.id, 'data-vote': pair[0], 'aria-pressed': String(chosen), text: (chosen ? '✓ ' : '') + pair[1] }));
          });
        }
        if (currentUser.role === 'admin') {
          $actions.append($('<button>', { type: 'button', 'class': 'btn btn-small btn-danger report-moderate', 'data-report-id': report.id, 'data-hidden': String(report.isHidden), text: report.isHidden ? 'Restore report' : 'Hide report' }));
        }
        $item.append($actions);
      }
      return $item;
    }

    function mountReportForm() {
      var $slot = $('#report-form-slot').empty();
      var conditions = CONDITIONS[resource.category] || [];
      var $form = $('<form>', { id: 'report-form', novalidate: 'novalidate' });
      var $select = $('<select>', { id: 'report-condition', name: 'condition', required: 'required' })
        .append($('<option>', { value: '', text: 'Choose an observation' }));
      conditions.forEach(function (condition) {
        $select.append($('<option>', { value: condition, text: CP.status.describe(condition).label }));
      });
      $form.append($('<h3>', { text: 'Share a resource observation' }))
        .append($('<div>', { 'class': 'form-field' }).append($('<label>', { 'for': 'report-condition', text: 'Current condition' }), $select, $('<p>', { 'class': 'form-error', 'data-error-for': 'condition' })))
        .append($('<div>', { 'class': 'form-field' }).append($('<label>', { 'for': 'report-comment', text: 'Comment (optional)' }), $('<textarea>', { id: 'report-comment', name: 'comment', maxlength: 500, rows: 3 }), $('<p>', { 'class': 'form-error', 'data-error-for': 'comment' })))
        .append($('<div>', { id: 'report-form-message', 'aria-live': 'polite' }))
        .append($('<button>', { type: 'submit', 'class': 'btn btn-primary', text: 'Submit report' }));
      $slot.append($form);
      $form.on('submit', function (event) {
        event.preventDefault();
        var condition = $select.val();
        var comment = $.trim($('#report-comment').val());
        $('[data-error-for]').text('');
        var errors = {};
        if (conditions.indexOf(condition) === -1) errors.condition = 'Choose a condition from the list.';
        if (comment.length > 500) errors.comment = 'Comment must be at most 500 characters.';
        Object.keys(errors).forEach(function (key) { $('[data-error-for="' + key + '"]').text(errors[key]); });
        if (Object.keys(errors).length) return;
        var $button = $form.find('[type="submit"]');
        CP.ui.setBusy($button, true, 'Submitting...');
        CP.api.send('POST', '/api/resources/' + id + '/reports', { condition: condition, comment: comment })
          .then(function () {
            CP.ui.showMessage($('#report-form-message'), 'success', 'Your observation was submitted.');
            $form.get(0).reset();
            return loadLive();
          }).catch(function (error) {
            CP.ui.showMessage($('#report-form-message'), 'error', error.message || 'The report could not be submitted.');
          }).then(function () { CP.ui.setBusy($button, false); });
      });
    }

    function renderReports(result, append) {
      var $box = $('#reports-box');
      if (!append) $box.empty();
      if (!result.ok) {
        if (!append) $box.append($('<p>', { 'class': 'muted', text: isMissing(result.error)
          ? 'Report history is not available yet.'
          : 'Recent reports could not be loaded.' }));
        return;
      }
      var reports = $.isArray(result.value && result.value.reports) ? result.value.reports : [];
      if (result.value && result.value.placeholder) {
        if (!append) $box.append($('<span>', { 'class': 'badge badge-sample', text: 'Sample data' }));
      }
      if (reports.length === 0 && !append) {
        $box.append($('<p>', { 'class': 'muted', text: 'No recent reports for this resource yet.' }));
        return;
      }
      var $list = append ? $box.find('.report-list') : $('<ul>', { 'class': 'report-list' });
      if (!$list.length) $list = $('<ul>', { 'class': 'report-list' });
      $.each(reports, function (index, report) { $list.append(renderReport(report)); });
      if (!$list.parent().length) $box.append($list);
      reportOffset = (result.value && result.value.offset || 0) + reports.length;
      $box.find('.report-load-more').remove();
      if (result.value && result.value.hasMore) {
        $box.append($('<button>', { type: 'button', 'class': 'btn btn-small report-load-more', text: 'Load older reports' }));
      }
    }

    function loadLive() {
      $('#status-box, #reports-box').empty().append(CP.ui.loading('Loading...'));
      return Promise.all([
        settle(CP.api.get('/api/resources/' + id + '/status')),
        settle(CP.api.get('/api/resources/' + id + '/reports?offset=0'))
      ]).then(function (results) {
        renderStatus(results[0]);
        renderReports(results[1], false);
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
      resource = result.value;
      currentUser = parts[1];
      renderResource(resource, currentUser);
      mountReportForm();
      $content.removeClass('is-hidden');
      return loadLive();
    });

    $('#reload-live').on('click', loadLive);
    $('#reports-box').on('click', '.report-vote', function () {
      var $button = $(this);
      CP.api.send('PUT', '/api/reports/' + encodeURIComponent($button.attr('data-report-id')) + '/vote', { vote: $button.attr('data-vote') })
        .then(loadLive).catch(function (error) { CP.ui.showMessage($('#reports-box'), 'error', error.message); });
    });
    $('#reports-box').on('click', '.report-load-more', function () {
      var $button = $(this).prop('disabled', true).text('Loading...');
      settle(CP.api.get('/api/resources/' + id + '/reports?offset=' + reportOffset)).then(function (result) {
        if (result.ok) renderReports(result, true);
        else $button.prop('disabled', false).text('Could not load older reports - try again');
      });
    });
    $('#reports-box').on('click', '.report-moderate', function () {
      var $button = $(this);
      var isHidden = $button.attr('data-hidden') !== 'true';
      CP.api.send('PATCH', '/api/reports/' + encodeURIComponent($button.attr('data-report-id')) + '/moderation', { isHidden: isHidden })
        .then(loadLive).catch(function (error) { CP.ui.showMessage($('#reports-box'), 'error', error.message); });
    });
  });
}(window, window.jQuery));
