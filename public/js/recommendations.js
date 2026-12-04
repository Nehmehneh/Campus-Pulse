(function (window, $) {
  'use strict';
  var CP = window.CP;
  var options = {
    study_area: ['quiet', 'busy', 'crowded', 'closed'],
    computer_lab: ['available', 'busy', 'limited', 'unavailable'],
    printer: ['available', 'out_of_order'],
    cafeteria: ['open', 'busy', 'closed']
  };

  function fillPreferences() {
    var category = $('#recommend-category').val();
    var $select = $('#recommend-preference').empty();
    options[category].forEach(function (observation) {
      $select.append($('<option>', { value: observation, text: CP.status.describe(observation).label }));
    });
  }

  function render(data) {
    var $list = $('#recommendation-results').empty();
    if (!data.resources.length) {
      $('#recommendation-message').text('No resources match that type and location. Try Any location.');
      return;
    }
    var hasBestMatch = false;
    data.resources.forEach(function (resource) {
      var unknown = resource.score === null;
      var rankLabel = 'Unknown';
      var rankClass = 'recommendation-unknown';
      if (!unknown && !hasBestMatch) {
        rankLabel = 'Recommended';
        rankClass = 'recommendation-best';
        hasBestMatch = true;
      } else if (!unknown) {
        rankLabel = 'Alternative';
        rankClass = 'recommendation-alternative';
      }
      var info = CP.status.describe(resource.status, resource.label);
      $list.append($('<li>', { 'class': 'recommendation-card card' }).append(
        $('<div>', { 'class': 'recommendation-copy' }).append(
          $('<h2>').append($('<a>', { href: '/resources/' + encodeURIComponent(resource.id), text: resource.name })),
          $('<p>', { 'class': 'muted', text: resource.building + ' · ' + resource.location }),
          $('<p>', { text: resource.explanation }),
          $('<span>', { 'class': 'status-pill ' + info.css, text: info.label }),
          $('<span>', { 'class': 'badge recommendation-rank ' + rankClass, text: rankLabel })
        ),
        $('<strong>', { 'class': 'recommendation-score' + (unknown ? ' recommendation-score-unknown' : ''), text: unknown ? 'Unknown' : resource.score + ' / 100' })
      ));
    });
    $('#recommendation-message').text('Sorted by observation match and report freshness. Reports expire after 120 minutes; unknown status receives no score.');
  }

  $(function () {
    fillPreferences();
    $('#recommend-category').on('change', fillPreferences);
    $('#recommendation-form').on('submit', function (event) {
      event.preventDefault();
      var query = new URLSearchParams({ category: $('#recommend-category').val(), preference: $('#recommend-preference').val(), location: $.trim($('#recommend-location').val()) || 'Any' });
      $('#recommendation-message').text('Finding compatible resources…');
      CP.api.get('/api/recommendations?' + query.toString()).then(render).catch(function (error) {
        $('#recommendation-message').text(error.message || 'Recommendations could not be loaded.');
      });
    });
  });
}(window, window.jQuery));
