/**
 * admin.js - resource management for administrators (/admin/resources).
 * The page itself and every API call are protected on the server; this file only
 * provides the interface. Rules in validateForm mirror utils/validators.js.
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
  var CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

  function validateForm(values) {
    var errors = {};
    if (!values.name) errors.name = 'Name is required.';
    else if (values.name.length < 2 || values.name.length > 120) errors.name = 'Name must be between 2 and 120 characters.';
    else if (CONTROL_CHARS.test(values.name)) errors.name = 'Name contains invalid characters.';

    if (!values.category) errors.category = 'Choose a category.';

    if (!values.building) errors.building = 'Building is required.';
    else if (values.building.length > 100) errors.building = 'Building must be at most 100 characters.';

    if (!values.location) errors.location = 'Location (floor / room) is required.';
    else if (values.location.length > 150) errors.location = 'Location must be at most 150 characters.';

    if (values.openingHours.length > 100) errors.openingHours = 'Opening hours must be at most 100 characters.';
    if (values.description.length > 2000) errors.description = 'Description must be at most 2000 characters.';

    if (values.capacity !== '' && (!/^\d+$/.test(values.capacity) || Number(values.capacity) > 100000)) {
      errors.capacity = 'Capacity must be a whole number between 0 and 100000.';
    }
    return errors;
  }

  $(function () {
    var $form = $('#resource-form');
    var $messages = $('#admin-messages');
    var $tableBody = $('#resource-rows');
    var $tableWrap = $('#table-wrap');
    var $state = $('#admin-state');
    var $save = $('#save-button');
    var $cancel = $('#cancel-edit');
    var resources = [];
    var editingId = null;

    /* ---- form ---- */
    function readForm() {
      return {
        name: $.trim($('#name').val()),
        category: $('#category').val() || '',
        building: $.trim($('#building').val()),
        location: $.trim($('#location').val()),
        openingHours: $.trim($('#openingHours').val()),
        capacity: $.trim($('#capacity').val()),
        description: $.trim($('#description').val())
      };
    }

    function startEdit(resource) {
      editingId = resource.id;
      $('#name').val(resource.name);
      $('#category').val(resource.category);
      $('#building').val(resource.building);
      $('#location').val(resource.location);
      $('#openingHours').val(resource.openingHours);
      $('#capacity').val(resource.capacity === null ? '' : String(resource.capacity));
      $('#description').val(resource.description);
      $('#form-title').text('Edit resource');
      $save.text('Save changes');
      $cancel.removeClass('is-hidden');
      CP.ui.clearFieldErrors($form);
      CP.ui.clearMessage($messages);
      $('#name').trigger('focus');
      $form.get(0).scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function resetForm() {
      editingId = null;
      $form.get(0).reset();
      $('#form-title').text('Add a new resource');
      $save.text('Add resource');
      $cancel.addClass('is-hidden');
      CP.ui.clearFieldErrors($form);
    }

    /* ---- table ---- */
    function cell(label, content) {
      var $td = $('<td>', { 'data-label': label });
      return typeof content === 'string' ? $td.text(content) : $td.append(content);
    }

    function renderRow(resource) {
      var $row = $('<tr>', { 'data-id': resource.id, 'class': resource.isActive ? '' : 'row-inactive' });
      var $actions = $('<td>', { 'class': 'cell-actions' }).append(
        $('<button>', { type: 'button', 'class': 'btn btn-small', 'data-action': 'edit', text: 'Edit' }),
        resource.isActive
          ? $('<button>', { type: 'button', 'class': 'btn btn-small btn-danger', 'data-action': 'deactivate', text: 'Deactivate' })
          : $('<button>', { type: 'button', 'class': 'btn btn-small', 'data-action': 'activate', text: 'Reactivate' })
      );
      $row.append(
        cell('Name', $('<a>', { href: '/resources/' + encodeURIComponent(resource.id), text: resource.name })),
        cell('Category', $('<span>', { 'class': 'badge ' + CP.format.categoryClass(resource.category), text: CP.format.categoryLabel(resource.category) })),
        cell('Location', resource.building + ' · ' + resource.location),
        cell('Status', $('<span>', { 'class': 'badge ' + (resource.isActive ? 'cat-computer_lab' : 'badge-inactive'), text: resource.isActive ? 'Active' : 'Inactive' })),
        $actions
      );
      return $row;
    }

    function renderTable() {
      $tableBody.empty();
      $state.empty();
      if (resources.length === 0) {
        $tableWrap.addClass('is-hidden');
        $state.append($('<div>', { 'class': 'empty-state' }).append($('<h2>', { text: 'No resources yet' }), $('<p>', { 'class': 'muted', text: 'Use the form above to add the first one.' })));
        return;
      }
      $tableWrap.removeClass('is-hidden');
      $.each(resources, function (index, resource) { $tableBody.append(renderRow(resource)); });
    }

    function loadResources() {
      $tableWrap.addClass('is-hidden');
      $state.empty().append(CP.ui.loading('Loading resources...'));
      return CP.api.get('/api/resources?includeInactive=true').then(function (data) {
        resources = data.resources || [];
        renderTable();
      }, function (error) {
        $state.empty().append(
          $('<div>', { 'class': 'error-state', role: 'alert' }).append(
            $('<p>', { text: error.message }),
            $('<button>', { type: 'button', 'class': 'btn', 'data-action': 'retry', text: 'Try again' })
          )
        );
      });
    }

    function findResource(id) {
      for (var i = 0; i < resources.length; i += 1) {
        if (String(resources[i].id) === String(id)) return resources[i];
      }
      return null;
    }

    /* ---- events ---- */
    $form.on('submit', function (event) {
      event.preventDefault();
      CP.ui.clearMessage($messages);
      CP.ui.clearFieldErrors($form);

      var values = readForm();
      var errors = validateForm(values);
      if (!$.isEmptyObject(errors)) {
        CP.ui.showFieldErrors($form, errors);
        CP.ui.showMessage($messages, 'error', 'Please correct the highlighted fields.');
        return;
      }

      var payload = $.extend({}, values, { capacity: values.capacity === '' ? null : Number(values.capacity) });
      var isEdit = editingId !== null;
      CP.ui.setBusy($save, true, 'Saving...');
      CP.api.send(isEdit ? 'PUT' : 'POST', '/api/resources' + (isEdit ? '/' + editingId : ''), payload).then(function (data) {
        CP.ui.setBusy($save, false);
        resetForm();
        CP.ui.showMessage($messages, 'success', 'Resource "' + data.resource.name + '" was ' + (isEdit ? 'updated.' : 'added.'));
        return loadResources();
      }, function (error) {
        CP.ui.setBusy($save, false);
        if (error.fields) CP.ui.showFieldErrors($form, error.fields);
        CP.ui.showMessage($messages, 'error', error.message);
      });
    });

    $cancel.on('click', function () {
      resetForm();
      CP.ui.clearMessage($messages);
    });

    $tableBody.on('click', 'button[data-action]', function () {
      var $button = $(this);
      var action = $button.attr('data-action');
      var resource = findResource($button.closest('tr').attr('data-id'));
      if (!resource) return;

      if (action === 'edit') {
        startEdit(resource);
        return;
      }
      if (action === 'deactivate' && !window.confirm('Deactivate "' + resource.name + '"? It will no longer appear in the resource directory.')) {
        return;
      }
      CP.ui.setBusy($button, true, 'Working...');
      CP.api.send('PATCH', '/api/resources/' + encodeURIComponent(resource.id) + '/' + action, {}).then(function () {
        CP.ui.showMessage($messages, 'success', 'Resource "' + resource.name + '" was ' + (action === 'deactivate' ? 'deactivated.' : 'reactivated.'));
        if (editingId === resource.id) resetForm();
        return loadResources();
      }, function (error) {
        CP.ui.setBusy($button, false);
        CP.ui.showMessage($messages, 'error', error.message);
      });
    });

    $state.on('click', '[data-action="retry"]', loadResources);

    /* ---- start ---- */
    CP.api.get('/api/resources/categories').then(function (data) {
      return data.categories;
    }, function () {
      return FALLBACK_CATEGORIES;
    }).then(function (categories) {
      $.each(categories, function (index, category) {
        $('#category').append($('<option>', { value: category.value, text: category.label }));
      });
      return loadResources();
    }).then(function () {
      // Link from the detail page: /admin/resources?edit=ID
      var editId = new window.URLSearchParams(window.location.search).get('edit');
      var resource = editId && findResource(editId);
      if (resource) startEdit(resource);
    });
  });

  CP.adminValidation = { validateForm: validateForm };
}(window, window.jQuery));
