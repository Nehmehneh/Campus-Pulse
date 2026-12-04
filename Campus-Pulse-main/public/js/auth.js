/**
 * auth.js - login and registration forms (jQuery).
 * Client-side checks give quick feedback; the server repeats every check.
 * The rules below mirror utils/validators.js.
 */
(function (window, $) {
  'use strict';

  var CP = window.CP;
  var EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;
  var NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;

  function validateEmail(value, errors) {
    if (!value) errors.email = 'E-mail is required.';
    else if (value.length > 254 || !EMAIL_PATTERN.test(value)) errors.email = 'Enter a valid e-mail address.';
  }

  function validateLoginForm(values) {
    var errors = {};
    validateEmail(values.email, errors);
    if (!values.password) errors.password = 'Password is required.';
    return errors;
  }

  function validateRegisterForm(values) {
    var errors = {};
    if (!values.name) errors.name = 'Name is required.';
    else if (values.name.length < 2 || values.name.length > 100) errors.name = 'Name must be between 2 and 100 characters.';
    else if (!NAME_PATTERN.test(values.name)) errors.name = 'Name may only contain letters, spaces, apostrophes, dots and hyphens.';

    validateEmail(values.email, errors);

    if (!values.password) errors.password = 'Password is required.';
    else if (values.password.length < 8) errors.password = 'Password must be at least 8 characters.';
    else if (values.password.length > 128) errors.password = 'Password must be at most 128 characters.';
    else if (!/[A-Za-z]/.test(values.password) || !/\d/.test(values.password)) {
      errors.password = 'Password must contain at least one letter and one number.';
    }

    if (!errors.password && values.confirmPassword !== values.password) {
      errors.confirmPassword = 'Passwords do not match.';
    }
    return errors;
  }

  function readValues($form) {
    var values = {};
    $form.find('input[name]').each(function () {
      var $input = $(this);
      var isPassword = $input.attr('type') === 'password';
      values[this.name] = isPassword ? $input.val() : $.trim($input.val());
    });
    return values;
  }

  /** Shared submit logic for both forms. */
  function handleForm($form, endpoint, validate, successText) {
    var $messages = $('#form-messages');
    var $button = $form.find('button[type="submit"]');

    $form.on('submit', function (event) {
      event.preventDefault();
      CP.ui.clearMessage($messages);
      CP.ui.clearFieldErrors($form);

      var values = readValues($form);
      var errors = validate(values);
      if (!$.isEmptyObject(errors)) {
        CP.ui.showFieldErrors($form, errors);
        CP.ui.showMessage($messages, 'error', 'Please correct the highlighted fields.');
        return;
      }

      CP.ui.setBusy($button, true, 'Please wait...');
      CP.api.send('POST', endpoint, values).then(function () {
        CP.ui.showMessage($messages, 'success', successText);
        window.location.assign('/resources');
      }, function (error) {
        CP.ui.setBusy($button, false);
        if (error.fields) CP.ui.showFieldErrors($form, error.fields);
        CP.ui.showMessage($messages, 'error', error.message);
        $form.find('input[type="password"]').val('');
      });
    });
  }

  $(function () {
    var $login = $('#login-form');
    var $register = $('#register-form');
    if ($login.length) handleForm($login, '/api/auth/login', validateLoginForm, 'Logged in. Redirecting...');
    if ($register.length) handleForm($register, '/api/auth/register', validateRegisterForm, 'Account created. Redirecting...');
  });

  // Exposed for the automated tests.
  CP.authValidation = { validateLoginForm: validateLoginForm, validateRegisterForm: validateRegisterForm };
}(window, window.jQuery));
