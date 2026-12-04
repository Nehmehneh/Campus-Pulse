/**
 * main.js - shared code loaded on every page (needs jQuery first).
 *
 * Defines the global `CP` namespace:
 *   CP.api      data access. Reading uses the native Fetch API (CP.api.get);
 *               sending forms/changes uses jQuery AJAX (CP.api.send).
 *   CP.ui       messages, loading indicators, form-error helpers.
 *   CP.format   dates and labels.
 *   CP.status   turns a status API response into text + CSS class.
 *   CP.whenReady  Promise that resolves with the logged-in user (or null).
 *
 * SAFE RENDERING RULE: text that comes from the server or from users is only
 * ever put on the page with .text() / .val() / .attr() or via
 * $('<tag>', { text: ... }). Never use .html() or innerHTML with such text.
 */
(function (window, $) {
  'use strict';

  var CP = window.CP = window.CP || {};

  /* ---------------------------------------------------------------- API */

  function ApiError(status, code, message, fields) {
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.message = message;
    this.fields = fields || null;
  }
  ApiError.prototype = Object.create(Error.prototype);
  ApiError.prototype.constructor = ApiError;

  var NETWORK_MESSAGE = 'Cannot reach the server. Check your connection and try again.';

  /** GET with the native Fetch API. Resolves with parsed JSON, rejects with ApiError. */
  function get(url, options) {
    var settings = $.extend({ redirectOn401: true }, options);
    return fetch(url, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    }).then(function (response) {
      return response.json().catch(function () { return null; }).then(function (data) {
        if (response.ok) return data;
        var error = (data && data.error) || {};
        if (response.status === 401 && settings.redirectOn401) {
          window.location.assign('/login');
        }
        throw new ApiError(response.status, error.code || 'HTTP_ERROR',
          error.message || 'The request failed (' + response.status + ').', error.fields);
      });
    }, function () {
      throw new ApiError(0, 'NETWORK_ERROR', NETWORK_MESSAGE);
    });
  }

  /** POST / PUT / PATCH with jQuery AJAX (JSON body). Returns a Promise. */
  function send(method, url, body) {
    return new Promise(function (resolve, reject) {
      $.ajax({
        url: url,
        method: method,
        contentType: 'application/json',
        data: JSON.stringify(body || {}),
        dataType: 'json',
        headers: { Accept: 'application/json' }
      }).done(function (data) {
        resolve(data);
      }).fail(function (xhr) {
        var error = (xhr.responseJSON && xhr.responseJSON.error) || {};
        if (xhr.status === 0) return reject(new ApiError(0, 'NETWORK_ERROR', NETWORK_MESSAGE));
        // A 401 on a page request means the session ended; a wrong password (/api/auth/*) must stay on the form.
        if (xhr.status === 401 && url.indexOf('/api/auth/') !== 0) window.location.assign('/login');
        return reject(new ApiError(xhr.status, error.code || 'HTTP_ERROR',
          error.message || 'The request failed (' + xhr.status + ').', error.fields));
      });
    });
  }

  CP.ApiError = ApiError;
  CP.api = { get: get, send: send };

  /* ------------------------------------------------------------ Format */

  var CATEGORY_LABELS = {
    study_area: 'Study Area',
    computer_lab: 'Computer Lab',
    printer: 'Printer',
    cafeteria: 'Cafeteria'
  };

  CP.format = {
    categoryLabel: function (value) {
      return Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, value) ? CATEGORY_LABELS[value] : 'Other';
    },
    categoryClass: function (value) {
      return Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, value) ? 'cat-' + value : '';
    },
    date: function (iso) {
      var date = new Date(iso);
      if (!iso || isNaN(date.getTime())) return '';
      return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    },
    dateTime: function (iso) {
      var date = new Date(iso);
      if (!iso || isNaN(date.getTime())) return '';
      return date.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    },
    timeAgo: function (iso) {
      var date = new Date(iso);
      if (!iso || isNaN(date.getTime())) return '';
      var minutes = Math.round((Date.now() - date.getTime()) / 60000);
      if (minutes < 1) return 'just now';
      if (minutes < 60) return minutes + ' min ago';
      var hours = Math.round(minutes / 60);
      if (hours < 24) return hours + ' h ago';
      return CP.format.date(iso);
    }
  };

  /* ------------------------------------------------------------ Status */

  var KNOWN_STATUS = {
    quiet: { label: 'Quiet', css: 'status-available' },
    available: { label: 'Available', css: 'status-available' },
    open: { label: 'Open', css: 'status-available' },
    busy: { label: 'Busy', css: 'status-busy' },
    crowded: { label: 'Crowded', css: 'status-busy' },
    limited: { label: 'Limited', css: 'status-busy' },
    unavailable: { label: 'Unavailable', css: 'status-unavailable' },
    full: { label: 'Full', css: 'status-unavailable' },
    closed: { label: 'Closed', css: 'status-unavailable' },
    out_of_order: { label: 'Out of order', css: 'status-unavailable' },
    unknown: { label: 'Unknown', css: 'status-unknown' }
  };

  /**
   * Describes a status value coming from Member 3's status API. The status is
   * NOT calculated here. Missing / empty values are shown as "Unknown";
   * a value we do not recognise is shown as it was sent (humanised) in neutral colours.
   */
  CP.status = {
    describe: function (value, label) {
      var key = typeof value === 'string' ? value.trim().toLowerCase() : '';
      if (!key) return KNOWN_STATUS.unknown;
      var known = Object.prototype.hasOwnProperty.call(KNOWN_STATUS, key) ? KNOWN_STATUS[key] : null;
      var text = (typeof label === 'string' && label.trim()) || (known && known.label) ||
        (key.charAt(0).toUpperCase() + key.slice(1).replace(/[_-]+/g, ' '));
      return { label: text.slice(0, 40), css: known ? known.css : 'status-unknown' };
    }
  };

  /* ---------------------------------------------------------------- UI */

  CP.ui = {
    /** Builds an alert box. type: success | error | info | warning */
    alert: function (type, text) {
      return $('<div>', {
        'class': 'alert alert-' + type,
        role: type === 'error' ? 'alert' : 'status',
        text: text
      });
    },
    showMessage: function ($container, type, text) {
      $container.empty().append(CP.ui.alert(type, text));
    },
    clearMessage: function ($container) {
      $container.empty();
    },
    /** A "Loading..." line with a spinner. */
    loading: function (text) {
      return $('<div>', { 'class': 'loading', role: 'status' })
        .append($('<span>', { 'class': 'spinner', 'aria-hidden': 'true' }))
        .append($('<span>', { text: text || 'Loading...' }));
    },
    /** Disables a button while a request is running and restores its text afterwards. */
    setBusy: function ($button, busy, busyText) {
      if (busy) {
        $button.data('label', $button.text()).prop('disabled', true).text(busyText || 'Please wait...');
      } else {
        $button.prop('disabled', false).text($button.data('label') || $button.text());
      }
    },
    clearFieldErrors: function ($form) {
      $form.find('.form-field').removeClass('has-error');
      $form.find('[data-error-for]').text('');
      $form.find('[aria-invalid]').removeAttr('aria-invalid');
    },
    /** fields: { fieldName: 'message' } - only names that exist in the form are used. */
    showFieldErrors: function ($form, fields) {
      var firstInvalid = null;
      $.each(fields || {}, function (name, message) {
        var $input = $form.find('[name]').filter(function () { return this.name === name; }).first();
        if (!$input.length) return;
        $input.closest('.form-field').addClass('has-error');
        $input.attr('aria-invalid', 'true');
        $form.find('[data-error-for]').filter(function () {
          return $(this).attr('data-error-for') === name;
        }).text(String(message));
        if (!firstInvalid) firstInvalid = $input;
      });
      if (firstInvalid) firstInvalid.trigger('focus');
    }
  };

  /* -------------------------------------------------------- Navigation */

  function navItem(href, text, currentPath) {
    var $link = $('<a>', { href: href, text: text });
    if (currentPath === href || (href !== '/' && currentPath.indexOf(href + '/') === 0)) {
      $link.attr('aria-current', 'page');
    }
    return $('<li>').append($link);
  }

  /** Fills the navigation bar with links that match the user's role. */
  function buildNav(user) {
    var $list = $('#nav-links').empty();
    var path = window.location.pathname;

    if (!user) {
      $list.append(navItem('/login', 'Log in', path), navItem('/register', 'Register', path));
      return;
    }
    $list.append(navItem('/resources', 'Resources', path));
    $list.append(navItem('/dashboard', 'Dashboard', path));
    $list.append(navItem('/recommendations', 'Recommendations', path));
    $list.append(navItem('/profile', 'My profile', path));
    if (user.role === 'admin') $list.append(navItem('/admin/resources', 'Manage resources', path));

    $list.append($('<li>').append(
      $('<span>', { 'class': 'nav-user' }).text(user.name)
        .append($('<span>', { 'class': 'role-tag', text: user.role }))
    ));
    $list.append($('<li>').append(
      $('<button>', { type: 'button', id: 'logout-button', 'class': 'nav-link', text: 'Log out' })
    ));
  }

  /* ----------------------------------------------------------- Session */

  CP.session = { user: null };

  CP.whenReady = new Promise(function (resolve) {
    $(function () {
      get('/api/auth/me', { redirectOn401: false }).then(function (data) {
        return data.user;
      }, function () {
        return null;
      }).then(function (user) {
        CP.session.user = user;
        buildNav(user);
        if (!user && $('body').attr('data-auth') === 'required') {
          window.location.assign('/login');
        }
        resolve(user);
      });
    });
  });

  $(function () {
    // Mobile menu button
    $('#nav-toggle').on('click', function () {
      var open = !$('#nav-links').hasClass('is-open');
      $('#nav-links').toggleClass('is-open', open);
      $(this).attr('aria-expanded', String(open));
    });

    // Log out (button is created by buildNav, so the handler is delegated)
    $(document).on('click', '#logout-button', function () {
      var $button = $(this);
      CP.ui.setBusy($button, true, 'Logging out...');
      send('POST', '/api/auth/logout', {}).then(function () {
        window.location.assign('/login');
      }, function () {
        CP.ui.setBusy($button, false);
        window.alert('Logging out failed. Please try again.');
      });
    });

    $('#footer-year').text(new Date().getFullYear());
  });

  // Back/forward button can restore a cached page of a user who has logged out.
  // Re-load pages that need a login so the session is checked again.
  $(window).on('pageshow', function (event) {
    var persisted = event.originalEvent && event.originalEvent.persisted;
    if (persisted && $('body').attr('data-auth') === 'required') window.location.reload();
  });
}(window, window.jQuery));
