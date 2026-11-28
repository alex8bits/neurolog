<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('title') — НейроЛог</title>
    <meta name="theme-color" content="#F1F6F5">
    <link rel="icon" href="/favicon.ico" sizes="32x32">
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <style>
        :root {
            color-scheme: light;
            --canvas: #f1f6f5;
            --surface: #ffffff;
            --ink: #16323a;
            --ink-muted: #587278;
            --line: #d8e4e3;
            --accent: #0f766e;
        }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            background: var(--canvas);
            color: var(--ink);
            font: 16px/1.6 ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
        }
        main {
            max-width: 760px;
            margin: 0 auto;
            padding: 32px 16px 48px;
        }
        article {
            background: var(--surface);
            border: 1px solid var(--line);
            border-radius: 12px;
            padding: 24px;
            overflow-wrap: anywhere;
        }
        h1 { font-size: 24px; line-height: 1.3; margin: 0 0 4px; }
        h2 { font-size: 18px; line-height: 1.4; margin: 28px 0 8px; }
        p, li { margin: 0 0 8px; }
        ul { padding-left: 22px; margin: 0 0 8px; }
        a { color: var(--accent); }
        .muted { color: var(--ink-muted); font-size: 14px; }
        @media (max-width: 480px) {
            article { padding: 16px; }
            h1 { font-size: 21px; }
        }
    </style>
</head>
<body>
    <main>
        <article>
            @yield('content')
        </article>
    </main>
</body>
</html>
