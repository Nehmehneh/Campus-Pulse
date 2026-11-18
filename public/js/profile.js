/**
 * profile.js - the account card on the profile page (/profile).
 * The reputation section is handled by reputation.js.
 */
(function (window, $) {
  'use strict';

  var CP = window.CP;

  $(function () {
    CP.whenReady.then(function (user) {
      if (!user) return;
      $('#acc-name').text(user.name);
      $('#acc-email').text(user.email);
      $('#acc-role').text(user.role === 'admin' ? 'Administrator' : 'Student');
      $('#acc-since').text(CP.format.date(user.createdAt) || 'Not available');
    });
  });
}(window, window.jQuery));
