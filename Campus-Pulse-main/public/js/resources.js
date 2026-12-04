/**
 * resources.js - resource directory page (/resources).
 * Data is read with the Fetch API (CP.api.get); the page is built with jQuery.
 * Search text, category and "clear filters" are kept in the URL (?search=&category=)
 * so a filtered list can be bookmarked or shared.
 */
(function (window, $) {
  'use strict';

  var CP = window.CP;
  var FALLBACK_CATEGORIES = [
    { value: 'study_area', label: 'Study Area' },
    { value: 'computer_lab', label: 'Computer Lab' },
    { value: 'printer', label: 'Printer' },
    { value: 'cafeteria', label: 'Cafeteria' }
  ];

  $(function () {
    var $search = $('#search');
    var $category = $('#category');
    var $grid = $('#resource-grid');
    var $state = $('#directory-state');
    var $count = $('#result-count');
    var requestCounter = 0; // lets us ignore answers that arrive late
    var debounceTimer = null;

    function filters() {
      return { search: $.trim($search.val()), category: $category.val() || '' };
    }

    function hasFilters() {
      var f = filters();
      return f.search !== '' || f.category !== '';
    }

    function syncUrl() {
      var f = filters();
      var query = $.param($.map(f, function (value, key) { return value ? { name: key, value: value } : null; }));
      window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : ''));
    }

    function fillCategories(categories) {
      $.each(categories, function (index, category) {
        $category.append($('<option>', { value: category.value, text: category.label }));
      });
    }

    function renderCard(resource, liveStatus) {
      var status = CP.status.describe(liveStatus && liveStatus.status, liveStatus && liveStatus.label);
      var $meta = $('<p>', { 'class': 'resource-meta' })
        .text(resource.building + ' · ' + resource.location);
      var $card = $('<article>', { 'class': 'resource-card' }).append(
        $('<span>', { 'class': 'badge ' + CP.format.categoryClass(resource.category), text: CP.format.categoryLabel(resource.category) }),
        $('<h3>').append($('<a>', { href: '/resources/' + encodeURIComponent(resource.id), text: resource.name })),
        $meta,
        $('<div>', { 'class': 'resource-live-status', 'data-resource-id': resource.id }).append(
          $('<span>', { 'class': 'status-pill ' + status.css, text: status.label }),
          $('<span>', { 'class': 'resource-status-freshness muted', text: liveStatus && liveStatus.updatedAt ? 'Updated ' + CP.format.timeAgo(liveStatus.updatedAt) : 'No active reports' })
        ),
        $('<p>', { 'class': 'resource-desc', text: resource.description || 'No description yet.' })
      );
      if (resource.openingHours) {
        $card.append($('<p>', { 'class': 'resource-meta' }).text('Hours: ' + resource.openingHours));
      }
      $card.append($('<a>', { 'class': 'btn btn-small', href: '/resources/' + encodeURIComponent(resource.id), text: 'View details' }));
      return $('<li>').append($card);
    }

    function showLoading() {
      $grid.empty();
      $count.text('');
      $state.empty().append(CP.ui.loading('Loading resources...'));
    }

    function showResults(resources, statuses) {
      $state.empty();
      $grid.empty();
      if (resources.length === 0) {
        $count.text('0 resources found');
        var $empty = $('<div>', { 'class': 'empty-state' }).append(
          $('<h2>', { text: hasFilters() ? 'No resources match your search' : 'No resources available yet' }),
          $('<p>', { 'class': 'muted', text: hasFilters() ? 'Try a different word or choose another category.' : 'Please check back later.' })
        );
        if (hasFilters()) {
          $empty.append($('<button>', { type: 'button', 'class': 'btn btn-primary', 'data-action': 'clear', text: 'Clear filters' }));
        }
        $state.append($empty);
        return;
      }
      $count.text(resources.length + (resources.length === 1 ? ' resource found' : ' resources found'));
      $.each(resources, function (index, resource) { $grid.append(renderCard(resource, statuses[resource.id])); });
    }

    function showError(error) {
      $grid.empty();
      $count.text('');
      $state.empty().append(
        $('<div>', { 'class': 'error-state', role: 'alert' }).append(
          $('<p>', { text: error.message || 'Resources could not be loaded.' }),
          $('<button>', { type: 'button', 'class': 'btn', 'data-action': 'retry', text: 'Try again' })
        )
      );
    }

    function load() {
      var ticket = ++requestCounter;
      var f = filters();
      var query = $.param($.map(f, function (value, key) { return value ? { name: key, value: value } : null; }));
      syncUrl();
      showLoading();
      CP.api.get('/api/resources' + (query ? '?' + query : '')).then(function (data) {
        return CP.api.get('/api/dashboard').then(function (overview) {
          var statuses = {};
          (overview.resources || []).forEach(function (item) { statuses[item.id] = item; });
          if (ticket === requestCounter) showResults(data.resources || [], statuses);
        }, function () {
          if (ticket === requestCounter) showResults(data.resources || [], {});
        });
      }, function (error) {
        if (ticket === requestCounter) showError(error);
      });
    }

    function refreshStatuses() {
      CP.api.get('/api/dashboard').then(function (overview) {
        var statuses = {};
        (overview.resources || []).forEach(function (item) { statuses[item.id] = item; });
        $('.resource-live-status').each(function () {
          var $box = $(this);
          var current = statuses[$box.attr('data-resource-id')];
          var status = CP.status.describe(current && current.status, current && current.label);
          $box.find('.status-pill').attr('class', 'status-pill ' + status.css).text(status.label);
          $box.find('.resource-status-freshness').text(current && current.updatedAt ? 'Updated ' + CP.format.timeAgo(current.updatedAt) : 'No active reports');
        });
      });
    }

    function clearFilters() {
      $search.val('');
      $category.val('');
      load();
      $search.trigger('focus');
    }

    // --- events ---
    $('#filter-form').on('submit', function (event) {
      event.preventDefault();
      window.clearTimeout(debounceTimer);
      load();
    });
    $search.on('input', function () {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(load, 300);
    });
    $category.on('change', load);
    $('#clear-filters').on('click', clearFilters);
    $state.on('click', '[data-action="clear"]', clearFilters);
    $state.on('click', '[data-action="retry"]', load);
    window.setInterval(refreshStatuses, 60000);

    // --- start: read filters from the URL, load categories, then resources ---
    var params = new window.URLSearchParams(window.location.search);
    var initialSearch = (params.get('search') || '').slice(0, 100);
    var initialCategory = params.get('category') || '';

    CP.api.get('/api/resources/categories').then(function (data) {
      return data.categories;
    }, function () {
      return FALLBACK_CATEGORIES; // the directory still works if this small request fails
    }).then(function (categories) {
      fillCategories(categories);
      $search.val(initialSearch);
      $category.val(initialCategory);
      if ($category.val() === null) $category.val('');
      load();
    });
  });
}(window, window.jQuery));
