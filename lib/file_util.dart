import 'package:charted/graph_card.dart';
import 'package:charted/storage.dart';

getNameIndex(contents, name) {
  var row = '';
  for (var line in contents.split('\n')) {
    if (line != '' && line.substring(0, line.lastIndexOf(' ')) == name) {
      row = line;
    }
  }

  return contents.indexOf(row);
}

readFile() => readData();

writeGraph(name, typeName) async {
  await appendData('$name $typeName\n\n');
}

writeDatum(name, dateTime, datum) async {
  final contents = await readData();

  final nameIndex = getNameIndex(contents, name); //fail?
  final insertIndex = contents.indexOf('\n\n', nameIndex);
  final updatedContents = contents.substring(0, insertIndex) +
      '\n${dateTime.millisecondsSinceEpoch} $datum' +
      contents.substring(insertIndex);

  await writeData(updatedContents);
}

editType(name, GraphType type) async {
  final contents = await readData();

  final nameIndex = getNameIndex(contents, name);
  final rowEndIndex = contents.indexOf('\n', nameIndex);

  await writeData(contents.substring(0, nameIndex) +
      '$name ${type.name}' +
      contents.substring(rowEndIndex));
}

eraseGraph(name) async {
  final contents = await readData();

  final nameIndex = getNameIndex(contents, name);
  final lastIndex = contents.indexOf('\n\n', nameIndex) + 2;

  await writeData(
      contents.substring(0, nameIndex) + contents.substring(lastIndex));
}

eraseDatum(name, DateTime dateTime) async {
  final contents = await readData();

  final nameIndex = getNameIndex(contents, name);
  final dateIndex =
      contents.indexOf(dateTime.millisecondsSinceEpoch.toString(), nameIndex);
  final lastIndex = contents.indexOf('\n', dateIndex) + 1;

  await writeData(
      contents.substring(0, dateIndex) + contents.substring(lastIndex));
}
