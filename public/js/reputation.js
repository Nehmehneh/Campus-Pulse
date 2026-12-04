/**
 * reputation.js - the "Contribution Reputation" section of the profile page.
 *
 * Member 1 only DISPLAYS reputation. The points are calculated, and the API is
 * provided, by Member 2 (GET /api/reputation/me - see docs/API.md for the
 * proposed JSON). This file never calculates points.
 *
 * Protection against showing the wrong person's data:
 *   1. the request has no user id - the server decides from the session;
 *   2. the response must contain `userId` and it must equal the logged-in user's
 *      id, otherwise nothing is displayed;
 *   3. results of older requests are ignored, and the section is emptied before
 *      every load;
 *   4. nothing is stored in the browser (no localStorage / cookies).
 */
(function (window, $) {
  'use strict';

  var CP = window.CP;
  var ENDPOINT = '/api/reputation/me';

  /**
   * Explanation shown until Member 2's API supplies its own `rules` list.
   * It is deliberately qualitative: the group has not agreed on a scoring formula.
   * Edit these lines (or send `rules` from the API) when the formula is final.
   */
  var DEFAULT_RULES = [
    'Submit helpful reports about campus resources.',
    'Reports that other students confirm as accurate can earn you reputation points.',
    'Reports that the community disputes may earn fewer points or none.'
  ];
  var DEFAULT_RULES_NOTE = 'Proposed rule – the exact scoring is still being agreed by the team.';

  function isNumber(value) {
    return typeof value === 'number' && isFinite(value);
  }

  /**
   * Checks an API response and returns { ok: true, model } or { ok: false, message }.
   * Pure function (no DOM) so it can be tested with sample responses.
   */
  function normalize(data, userId) {
    if (!data || typeof data !== 'object' || $.isArray(data)) {
      return { ok: false, message: 'The reputation service returned an unexpected response.' };
    }
    if (data.userId === undefined || data.userId === null || String(data.userId) !== String(userId)) {
      return { ok: false, message: 'The reputation data does not belong to your account, so it was not displayed.' };
    }
    if (!isNumber(data.totalPoints)) {
      return { ok: false, message: 'The reputation service returned an unexpected response.' };
    }

    var stats = [];
    [['reportsSubmitted', 'Reports submitted'], ['confirmedReports', 'Confirmed by others'], ['disputedReports', 'Disputed by others']]
      .forEach(function (pair) {
        if (isNumber(data[pair[0]])) stats.push({ label: pair[1], value: data[pair[0]] });
      });

    // Leaderboard position (optional, provided by GET /api/reputation/me)
    if (isNumber(data.rank) && data.rank > 0) stats.push({ label: 'Leaderboard rank', value: '#' + data.rank });

    var contributions = [];
    if ($.isArray(data.recentContributions)) {
      data.recentContributions.slice(0, 10).forEach(function (item) {
        if (item && isNumber(item.points)) {
          contributions.push({
            description: typeof item.description === 'string' ? item.description : 'Contribution',
            resourceName: typeof item.resourceName === 'string' ? item.resourceName : '',
            points: item.points,
            createdAt: item.createdAt
          });
        }
      });
    }

    var rules = $.isArray(data.rules)
      ? data.rules.filter(function (rule) { return typeof rule === 'string' && rule.trim(); }).slice(0, 6).map(function (rule) { return rule.slice(0, 200); })
      : [];

    var reports = isNumber(data.reportsSubmitted) ? data.reportsSubmitted : 0;
    return {
      ok: true,
      model: {
        totalPoints: data.totalPoints,
        stats: stats,
        contributions: contributions,
        rules: rules,
        isEmpty: data.totalPoints === 0 && contributions.length === 0 && reports === 0,
        placeholder: data.placeholder === true
      }
    };
  }

  function formatPoints(points) {
    return (points > 0 ? '+' : '') + points;
  }

  $(function () {
    var $section = $('#reputation-section');
    if (!$section.length) return;

    var $body = $('#reputation-body');
    var ticket = 0;

    function renderHowItWorks(rules) {
      var custom = rules.length > 0;
      var $list = $('<ul>');
      $.each(custom ? rules : DEFAULT_RULES, function (index, rule) { $list.append($('<li>', { text: rule })); });
      var $box = $('<div>', { 'class': 'how-it-works' }).append($('<h3>', { text: 'How reputation points are earned' }), $list);
      if (!custom) $box.append($('<p>', { 'class': 'form-hint', text: DEFAULT_RULES_NOTE }));
      return $box;
    }

    function renderContribution(item) {
      var $left = $('<div>').append($('<div>', { text: item.description }));
      var sub = [];
      if (item.resourceName) sub.push(item.resourceName);
      if (item.createdAt) sub.push(CP.format.timeAgo(item.createdAt));
      if (sub.length) $left.append($('<div>', { 'class': 'contrib-sub', text: sub.join(' · ') }));
      return $('<li>', { 'class': 'contrib-item' }).append(
        $left,
        $('<span>', { 'class': 'contrib-points' + (item.points < 0 ? ' negative' : ''), text: formatPoints(item.points) + ' pts' })
      );
    }

    function renderModel(model) {
      $body.empty();
      if (model.placeholder) {
        $body.append($('<span>', { 'class': 'badge badge-sample', text: 'Sample data – reputation service not connected yet' }));
      }

      if (model.isEmpty) {
        $body.append($('<div>', { 'class': 'empty-state' }).append(
          $('<h3>', { text: 'No reputation yet' }),
          $('<p>', { 'class': 'muted', text: 'Submit reports about campus resources. When other students confirm them, your points will appear here.' }),
          $('<a>', { 'class': 'btn btn-primary', href: '/resources', text: 'Browse resources' })
        ));
        $body.append(renderHowItWorks(model.rules));
        return;
      }

      var $summary = $('<div>', { 'class': 'rep-summary' }).append(
        $('<div>', { 'class': 'rep-points' }).append(
          $('<span>', { 'class': 'rep-points-number', id: 'rep-total', text: String(model.totalPoints) }),
          $('<span>', { 'class': 'rep-points-label', text: 'Reputation points' })
        )
      );
      if (model.stats.length) {
        var $stats = $('<div>', { 'class': 'stat-grid' });
        $.each(model.stats, function (index, stat) {
          $stats.append($('<div>', { 'class': 'stat' }).append(
            $('<span>', { 'class': 'stat-value', text: String(stat.value) }),
            $('<span>', { 'class': 'stat-label', text: stat.label })
          ));
        });
        $summary.append($stats);
      }
      $body.append($summary);

      if (model.contributions.length) {
        var $list = $('<ul>', { 'class': 'contrib-list' });
        $.each(model.contributions, function (index, item) { $list.append(renderContribution(item)); });
        $body.append($('<h3>', { text: 'Recent contributions' }), $list);
      }
      $body.append(renderHowItWorks(model.rules));
    }

    function renderError(message, canRetry) {
      var $box = $('<div>', { 'class': 'error-state', role: 'alert' }).append($('<p>', { text: message }));
      if (canRetry) $box.append($('<button>', { type: 'button', 'class': 'btn', id: 'reputation-retry', text: 'Try again' }));
      $body.empty().append($box);
    }

    function load() {
      var user = CP.session.user;
      if (!user) return;
      var myTicket = ++ticket;
      $section.attr('data-user-id', String(user.id));
      $body.empty().append(CP.ui.loading('Loading your reputation...')); // clears any previous data first

      CP.api.get(ENDPOINT).then(function (data) {
        if (myTicket !== ticket || !CP.session.user || CP.session.user.id !== user.id) return;
        var result = normalize(data, user.id);
        if (result.ok) renderModel(result.model);
        else renderError(result.message, true);
      }, function (error) {
        if (myTicket !== ticket) return;
        renderError(error.status === 404 || error.status === 501
          ? 'The reputation service is not available yet. Please check back later.'
          : (error.message || 'Your reputation could not be loaded.'), true);
      });
    }

    $section.on('click', '#reputation-retry', load);
    $('#reputation-refresh').on('click', load);
    CP.whenReady.then(load);
  });

  CP.reputation = { normalize: normalize, DEFAULT_RULES: DEFAULT_RULES };
}(window, window.jQuery));
