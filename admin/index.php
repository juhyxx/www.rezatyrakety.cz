<?php
declare(strict_types=1);
require_once __DIR__ . '/lib.php';

security_headers();
header("Content-Security-Policy: default-src 'self'; img-src 'self' data: https://tile.openstreetmap.org; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");

$v = fn(string $f) => substr(md5_file(__DIR__ . "/$f") ?: '', 0, 8);
?>
<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title>Administrace · Rezatý Rakety</title>
    <link rel="icon" href="../favicon.ico" sizes="any">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fira+Sans:ital,wght@0,400;0,600;0,700;1,400&family=Special+Elite&display=swap">
    <link rel="stylesheet" href="admin.css?<?= $v('admin.css') ?>">
    <script src="admin.js?<?= $v('admin.js') ?>" defer></script>
</head>
<body data-v-booking-js="<?= $v('booking.js') ?>" data-v-booking-css="<?= $v('booking.css') ?>">
    <!-- Přihlášení -->
    <main id="login" class="login" hidden>
        <form class="login-card" id="login-form" autocomplete="on">
            <img src="../logo/logo-velke.svg" alt="Rezatý Rakety" class="login-logo" width="260">
            <h1>Administrace</h1>
            <span class="rule"></span>
            <label>Jméno
                <input name="username" autocomplete="username" required autofocus>
            </label>
            <label>Heslo
                <input name="password" type="password" autocomplete="current-password" required>
            </label>
            <p class="form-error" id="login-error" role="alert" hidden></p>
            <button class="btn btn-rust btn-block" type="submit">Přihlásit</button>
        </form>
    </main>

    <!-- Aplikace -->
    <div id="app" hidden>
        <header class="topbar">
            <a class="brand" href="#/prehled">
                <img src="../logo/logo-male.svg" alt="" width="44" height="40">
                <span>Rezatý&nbsp;Rakety <small>admin</small></span>
            </a>
            <nav class="nav" id="nav">
                <a href="#/prehled" data-view="prehled">Přehled</a>
                <a href="#/koncerty" data-view="koncerty">Koncerty</a>
                <a href="#/kluby" data-view="kluby">Kluby</a>
                <a href="#/booking" data-view="booking">Booking</a>
                <a href="#/messaging" data-view="messaging">Messaging</a>
                <a href="#/uzivatele" data-view="uzivatele">Uživatelé</a>
            </nav>
            <div class="who">
                <span id="who-name"></span>
                <button class="btn btn-ghost btn-sm" id="logout" type="button">Odhlásit</button>
            </div>
        </header>
        <main class="content" id="view" tabindex="-1"></main>
    </div>

    <dialog id="modal" class="modal">
        <form method="dialog" id="modal-form" novalidate>
            <header class="modal-head">
                <h2 id="modal-title"></h2>
                <button class="icon-btn" type="button" data-act="cancel" aria-label="Zavřít">×</button>
            </header>
            <div class="modal-body" id="modal-body"></div>
            <p class="form-error" id="modal-error" role="alert" hidden></p>
            <footer class="modal-foot" id="modal-foot"></footer>
        </form>
    </dialog>

    <div class="toasts" id="toasts" aria-live="polite"></div>
</body>
</html>
