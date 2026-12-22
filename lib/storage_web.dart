import 'dart:js_interop';

// Same text format as data.txt in the app, kept in the browser's localStorage.
const _key = 'charted.data';

@JS('localStorage.getItem')
external JSString? _getItem(JSString key);

@JS('localStorage.setItem')
external void _setItem(JSString key, JSString value);

Future<bool> dataExists() async => _getItem(_key.toJS) != null;

Future<String> readData() async => _getItem(_key.toJS)?.toDart ?? '';

Future<void> writeData(String contents) async =>
    _setItem(_key.toJS, contents.toJS);

Future<void> appendData(String text) async =>
    writeData(await readData() + text);
