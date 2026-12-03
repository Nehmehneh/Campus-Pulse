'use strict';

/**
 * HTML pages. The files live in public/pages and are NOT served statically:
 * they are sent through these routes so the server can enforce login / admin
 * rules before the browser receives anything.
 */

const path = require('path');
const express = require('express');
const {
  requireAuthPage,
  requireAdminPage,
  redirectIfAuthenticated,
} = require('../middleware/auth');

const PAGES_DIR = path.join(__dirname, '..', 'public', 'pages');
const router = express.Router();

const page = (file) => (req, res) => res.sendFile(path.join(PAGES_DIR, file));

router.get('/', (req, res, next) => {
  // Logged-in users go to the directory, everybody else to the login page.
  requireAuthPage(req, res, next);
}, (req, res) => res.redirect('/resources'));

router.get('/login', redirectIfAuthenticated, page('login.html'));
router.get('/register', redirectIfAuthenticated, page('register.html'));

router.get('/resources', requireAuthPage, page('resources.html'));
router.get('/resources/:id', requireAuthPage, page('resource-detail.html'));
router.get('/dashboard', requireAuthPage, page('dashboard.html'));
router.get('/recommendations', requireAuthPage, page('recommendations.html'));
router.get('/profile', requireAuthPage, page('profile.html'));

router.get('/admin/resources', requireAdminPage, page('admin-resources.html'));

module.exports = router;
