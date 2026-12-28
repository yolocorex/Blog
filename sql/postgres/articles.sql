INSERT INTO "articles" ("id", "user_id", "category_id", "title", "summary", "content", "cover_image", "view_count", "favorite_count", "comment_count", "created_at", "updated_at") VALUES
  (1, 1, 1, 'JavaScript数据处理常用函数大全', '本文系统整理 JavaScript 中数组、对象、字符串数据类型的高频处理函数，详解 forEach、map、filter、reduce 等核心函数的用法、参数与实战场景，帮助开发者高效解决各类数据处理问题。', '# String

#### replace()

###### 用来查找匹配一个正则表达式的字符串，然后使用新字符串代替匹配的字符串。

**语法**

```javascript
stringObject.replace(regexp/substr,replacement)
```

| 参数          | 描述                                                                                                                                                 |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| regexp/substr | **必需**。规定子字符串或要替换的模式的 RegExp 对象。请注意，如果该值是一个字符串，则将它作为要检索的直接量文本模式，而不是首先被转换为 RegExp 对象。 |
| replacement   | **必需**。一个字符串值。规定了替换文本或生成替换文本的函数。                                                                                         |

**返回值**

$\color{fuchsia} {一个新的字符串，不改变原字符串}$。字符串 stringObject 的 replace() 方法执行的是查找并替换的操作。它将在 stringObject 中查找与 regexp 相匹配的子字符串，然后用 _replacement_ 来替换这些子串。如果 regexp 具有全局标志 g，那么 replace() 方法将替换所有匹配的子串。否则，它只替换第一个匹配子串。

**例子**

```javascript
var str = ''hello world!''
console.log(str.replace(''o'', ''123'')) // hell123 world!
console.log(str.replace(/o/g, ''123'')) // hell123 w123rld!
console.log(str) // ''hello world!''
```

#### split()

###### 通过将字符串划分成子串，将一个字符串做成一个字符串数组。

**语法**

```javascript
stringObject.split(separator,howmany)
```

| 参数      | 描述                                                                                                                                                           |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| separator | **必需**。字符串或正则表达式，从该参数指定的地方分割 stringObject。                                                                                            |
| howmany   | **可选**。该参数可指定返回的数组的最大长度。如果设置了该参数，返回的子串不会多于这个参数指定的数组。如果没有设置该参数，整个字符串都会被分割，不考虑它的长度。 |

**返回值**

$\color{fuchsia} {返回一个新的字符串数组}$。该数组是通过在 _separator_ 指定的边界处将字符串 stringObject 分割成子串创建的。返回的数组中的字串不包括 _separator_ 自身。但是，如果 _separator_ 是包含子表达式的正则表达式，那么返回的数组中包括与这些子表达式匹配的字串（但不包括与整个正则表达式匹配的文本）。

**例子**

```javascript
var str = ''How are you doing today?''
console.log(str.split(" ")) // [''How'', ''are'', ''you'', ''doing'', ''today'']
console.log(str.split(" ", 4)) // [''How'', ''are'', ''you'', ''doing'']
console.log(str) // ''How are you doing today?''
```

#### length()

###### 返回字符串的长度，所谓字符串的长度是指其包含的字符的个数。

**语法**

```javascript
stringObject.length
```

例子

```javascript
var str = ''How are you doing today?''
console.log(str.length) //24
```

#### lastIndexOf()

###### 查找并返回子字符串最后出现的位置，在字符串中的指定位置从后向前搜索。找不到返回-1，区分大小写。

**语法**

```javascript
stringObject.lastIndexOf(searchvalue,fromindex)
```

| 参数          | 描述                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| _searchvalue_ | **必需**。规定需检索的字符串值。                                                                                                            |
| _fromindex_   | **可选**。规定在字符串中开始检索的位置。它的合法取值是 0 到 _stringObject_.length - 1。如省略该参数，则将从字符串的最后一个字符处开始检索。 |

**返回值**

如果在 _stringObject_ 中的 _fromindex_ 位置之前存在 _searchvalue_，则返回的是出现的最后一个 _searchvalue_ 的位置。_stringObject_ 中的字符位置是从 0 开始的。如果要检索的字符串值没有出现，则该方法返回 -1。

**例子**

```javascript
var str = ''How are you doing today?''
console.log(str.lastIndexOf(''o'')) //19 从字符串尾部往前查找第一个符合条件的字符串的索引
console.log(str.lastIndexOf(''o'', 13)) //13 从规定开始检索的位置往前查找第一个符合条件的字符串的索引。
console.log(str.lastIndexOf(''oo'')) // -1
console.log(str.lastIndexOf(''oo'', 10)) // -1
```

#### indexOf()

###### 返回字符串中一个子串第一处出现的索引。如果没有匹配项，返回 -1 。

**语法**

```javascript
stringObject.indexOf(searchvalue,fromindex)
```

| 参数        | 描述                                                                                                                              |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------- |
| searchvalue | **必需**。规定需检索的字符串值。                                                                                                  |
| fromindex   | **可选**。规定在字符串中开始检索的位置。它的合法取值是 0 到 stringObject.length - 1。如省略该参数，则将从字符串的首字符开始检索。 |

**返回值**

该方法将从头到尾地检索字符串 stringObject，看它是否含有子串 searchvalue。开始检索的位置在字符串的 fromindex 处或字符串的开头（没有指定 fromindex 时）。如果找到一个 searchvalue，则返回 searchvalue 的第一次出现的位置。stringObject 中的字符位置是从 0 开始的。

**例子**

```javascript
var str = ''How are you doing today?''
console.log(str.indexOf(''o'')) //1
console.log(str.indexOf(''o'', 13)) //13
console.log(str.indexOf(''oo'')) // -1
console.log(str.indexOf(''oo'', 10)) // -1
```

#### concat()

###### 将两个或多个字符的文本组合起来，返回一个新的字符串。

**语法**

```javascript
stringObject.concat(stringX,stringX,...,stringX)
```

| 参数    | 描述                                                   |
| ------- | ------------------------------------------------------ |
| stringX | **必需**。将被连接为一个字符串的一个或多个字符串对象。 |

**返回值**

$\color{fuchsia} {返回一个新的字符串，不改变原字符串}$。concat() 方法将把它的所有参数转换成字符串，然后按顺序连接到字符串 stringObject 的尾部，并返回连接后的字符串。

**例子**

```javascript
var str1="Hello "
var str2="world!"
console.log(str1.concat(str2)) // Hello world!
console.log(str1) // Hello
```

#### slice()

###### 提取字符串的一部分，并返回一个新字符串。

**语法**

```java
stringObject.slice(start,end)
```

| 参数  | 描述                                                                                                                                                            |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| start | 要抽取的片断的起始下标。如果是负数，则该参数规定的是从字符串的尾部开始算起的位置。也就是说，-1 指字符串的最后一个字符，-2 指倒数第二个字符，以此类推。          |
| end   | 紧接着要抽取的片段的结尾的下标。若未指定此参数，则要提取的子串包括 start 到原字符串结尾的字符串。如果该参数是负数，那么它规定的是从字符串的尾部开始算起的位置。 |

**返回值**

$\color{fuchsia} {返回一个新的字符串，不改变原字符串}$。包括字符串 stringObject 从 start 开始（包括 start）到 end 结束（不包括 end）为止的所有字符。

**例子**

```javascript
var str = ''How are you doing today?''
console.log(str.slice(13)) // oing today?
console.log(str.slice(13, 17)) // oing
console.log(str.slice(-8, 17)) // g
console.log(str.slice(8, -10)) // you do
console.log(str.slice(-14, -10)) // u do
console.log(str) // How are you doing today?
```

#### substr()

###### 返回一个从指定位置开始的指定长度的子字符串。

**语法**

```javascript
stringObject.substr(start,length)
```

| 参数     | 描述                                                                                                                                                                       |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _start_  | **必需**。要抽取的子串的起始下标。必须是数值。如果是负数，那么该参数声明从字符串的尾部开始算起的位置。也就是说，-1 指字符串中最后一个字符，-2 指倒数第二个字符，以此类推。 |
| _length_ | **可选**。子串中的字符数。必须是数值。如果省略了该参数，那么返回从 _stringObject_ 的开始位置到结尾的字串。                                                                 |

**返回值**

$\color{fuchsia} {返回一个新的字符串，不改变原字符串}$，包含从 _stringObject_ 的 _start_（包括 start 所指的字符） 处开始的 _length_ 个字符。如果没有指定 _length_，那么返回的字符串包含从 _start_ 到 _stringObject_ 的结尾的字符。

**$\color{red} {注意}$**

ECMAscript 没有对该方法进行标准化，因此反对使用它。在 IE 4 中，参数 _start_ 的值无效。在这个 BUG 中，_start_ 规定的是第 0 个字符的位置。在之后的版本中，此 BUG 已被修正。

**例子**

```javascript
var str = ''How are you doing today?''
console.log(str.substr(13)) // oing today?
console.log(str.substr(13, 4)) // oing
console.log(str.substr(-8, 5)) // g tod
console.log(str) // How are you doing today?
```

#### substring()

###### 返回字符串的一个子串。传入参数是起始位置和结束位置。

**语法**

```javascript
stringObject.substring(start,stop)
```

| 参数    | 描述                                                                                 |
| ------- | ------------------------------------------------------------------------------------ |
| _start_ | **必需**。一个非负的整数，规定要提取的子串的第一个字符在 stringObject 中的位置。     |
| _stop_  | **可选**。一个非负的整数，比要提取的子串的最后一个字符在 stringObject 中的位置多 1。 |

**返回值**

**$\color{fuchsia} {返回一个新的字符串，不会改变原字符串}$**。该字符串值包含 _stringObject_ 的一个子字符串，其内容是从 _start_ 处到 _stop_-1 处的所有字符，其长度为 _stop_ 减 _start_。substring() 方法返回的子串包括 _start_ 处的字符，但不包括 _stop_ 处的字符。如果参数 _start_ 与 _stop_ 相等，那么该方法返回的就是一个空串（即长度为 0 的字符串）。如果 _start_ 比 _stop_ 大，那么该方法在提取子串之前会先交换这两个参数。

**$\color{red} {注意}$**

与 [slice()](https://www.w3school.com.cn/jsref/jsref_slice_string.asp) 和 [substr()](https://www.w3school.com.cn/jsref/jsref_substr.asp) 方法不同的是，substring() 不接受负的参数。

**例子**

```javascript
var str = ''How are you doing today?''
console.log(str.substring(10)) // u doing today?
console.log(str.substring(5, 10)) // re yo
console.log(str.substring(10, 5)) // re yo
console.log(str) // How are you doing today?
```

#### trim()

###### 删除字符串两端的空白符。

**语法**

```javascript
stringObject.trim()
```

**返回值**

**$\color{fuchsia} {返回一个新的字符串，不会改变原字符串}$**。该方法用于删除字符串的头尾空白符，空白符包括：空格、制表符 tab、换行符等其他空白符等，不会改变原始字符串，且不适用于 null, undefined, Number 类型。

**例子**

```javascript
var str = ''  hello world!  ''
console.log(str.trim()) // ''hello world!''
console.log(str) // ''  hello world!  ''
```

#### charAt()

###### 返回指定位置的字符。

**语法**

```javascript
stringObject.charAt(index)
```

| 参数  | 描述                                                           |
| ----- | -------------------------------------------------------------- |
| index | **必需**。表示字符串中某个位置的数字，即字符在字符串中的下标。 |

**返回值**

返回指定位置的字符。字符串中第一个字符的下标是 0。如果参数 index 不在 0 与 string.length 之间，该方法将返回一个空字符串。

**例子**

```javascript
var str="Hello world!"
console.log(str.charAt(1)) // e
```

#### charCodeAt()

###### 获取指定位置处字符的ASCII码。

**语法**

```javascript
stringObject.charCodeAt(index)
```

| 参数  | 描述                                                           |
| ----- | -------------------------------------------------------------- |
| index | **必需**。表示字符串中某个位置的数字，即字符在字符串中的下标。 |

**返回值**

返回指定位置的字符的 Unicode 编码。这个返回值是 0 - 65535 之间的整数。字符串中第一个字符的下标是 0。如果 index 是负数，或大于等于字符串的长度，则 charCodeAt() 返回 NaN。

**例子**

```javascript
var str="Hello world!"
console.log(str.charCodeAt(1))  // 101
console.log(str.charCodeAt(30))  // NaN
console.log(str.charCodeAt(-1))  // NaN
```

#### match()

###### 检查一个字符串是否匹配一个正则表达式。

**语法**

```javascript
stringObject.match(searchvalue)
stringObject.match(regexp)
```

| 参数        | 描述                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| searchvalue | **必需**。规定要检索的字符串值。                                                                                                     |
| regexp      | **必需**。规定要匹配的模式的 RegExp 对象。如果该参数不是 RegExp 对象，则需要首先把它传递给 RegExp 构造函数，将其转换为 RegExp 对象。 |

**返回值**

存放匹配结果的数组。该数组的内容依赖于 regexp 是否具有全局标志 g。如果 regexp 没有标志 g，那么 match() 方法就只能在 stringObject 中执行一次匹配。如果没有找到任何匹配的文本， match() 将返回 null。否则，它将返回一个数组，其中存放了与它找到的匹配文本有关的信息。该数组的第 0 个元素存放的是匹配文本，而其余的元素存放的是与正则表达式的子表达式匹配的文本。除了这些常规的数组元素之外，返回的数组还含有两个对象属性。index 属性声明的是匹配文本的起始字符在 stringObject 中的位置，input 属性声明的是对 stringObject 的引用。

如果 regexp 具有标志 g，则 match() 方法将执行全局检索，找到 stringObject 中的所有匹配子字符串。若没有找到任何匹配的子串，则返回 null。如果找到了一个或多个匹配子串，则返回一个数组。不过全局匹配返回的数组的内容与前者大不相同，它的数组元素中存放的是 stringObject 中所有的匹配子串，而且也没有 index 属性或 input 属性。

**$\color{red} {注意}$**

在全局检索模式下，match() 即不提供与子表达式匹配的文本的信息，也不声明每个匹配子串的位置。如果您需要这些全局检索的信息，可以使用 RegExp.exec()。

**例子**

```javascript
var str="1 plus 2 equal 3"
// 检索字符串中的所有数字
console.log(str.match(/\d+/g))  // [''1'', ''2'', ''3'']
console.log(str.match(/\d+/)) // [''1'', index: 0, input: ''1 plus 2 equal 3'', groups: undefined]
console.log(str.match(''us''))  // [''us'', index: 4, input: ''1 plus 2 equal 3'', groups: undefined]
console.log(str.match(''uu''))  // null
```

#### search()

###### 执行一个正则表达式匹配查找。如果查找成功，返回字符串中匹配的索引值。否则返回 -1 。

**语法**

```javascript
stringObject.search(regexp)
```

| 参数   | 描述                                                                           |
| ------ | ------------------------------------------------------------------------------ |
| regexp | 该参数可以是需要在 stringObject 中检索的子串，也可以是需要检索的 RegExp 对象。 |

**返回值**

stringObject 中第一个与 regexp 相匹配的子串的起始位置。如果没有找到任何匹配的子串，则返回 -1。search() 方法不执行全局匹配，它将忽略标志 g。它同时忽略 regexp 的 lastIndex 属性，并且总是从字符串的开始进行检索，这意味着它总是返回 stringObject 的第一个匹配的位置。

**例子**

```javascript
var str="Hello world!"
console.log(str.search(/Hello/))  // 0
console.log(str.search(/heLLo/))  // -1
console.log(str.search(/heLLo/i))  // 0
```

#### toLowerCase()

###### 将整个字符串转成小写字母。

**语法**

```javascript
stringObject.toLowerCase()
```

**返回值**

返回一个新的字符串，在其中 stringObject 的所有大写字符全部被转换为了小写字符。

**例子**

```javascript
var str="HELLO world!"
console.log(str.toLowerCase())  // hello world!
```

#### toUpperCase()

###### 将整个字符串转成大写字母。

**语法**

```javascript
stringObject.toUpperCase()
```

**返回值**

返回一个新的字符串，在其中 stringObject 的所有小写字符全部被转换为了大写字符。

**例子**

```javascript
var str="hello world!"
console.log(str.toUpperCase())  // HELLO WORLD!
```

#### link()

###### 将字符串显示为链接。

**语法**

```javascript
stringObject.link(url)
```

| 参数 | 描述                         |
| ---- | ---------------------------- |
| url  | **必需**。规定要链接的 URL。 |

**例子**

```javascript
var str="hello world!"
console.log(str.link("http://www.baidu.com"))  // <a href="http://www.baidu.com">hello world!</a>
```

#### anchor()

###### 创建 HTML 锚。

**语法**

```javascript
stringObject.anchor(anchorname)
```

| 参数       | 描述                     |
| ---------- | ------------------------ |
| anchorname | **必需**。为锚定义名称。 |

**例子**

```javascript
var str="hello world!"
console.log(str.anchor("myanchor"))  // <a name="myanchor">hello world!</a>
```

#### fontcolor()

###### 使用指定的颜色来显示字符串。

**语法**

```javascript
stringObject.fontcolor(color)
```

| 参数  | 描述                                                                                                    |
| ----- | ------------------------------------------------------------------------------------------------------- |
| color | **必需**。为字符串规定 font-color。该值必须是颜色名(red)、RGB 值(rgb(255,0,0))或者十六进制数(#FF0000)。 |

**例子**

```html
<script type="text/javascript">
	var str="Hello world!"
	document.write(str.fontcolor("Red"))	// 文本显示红色
</script>
```

#### fontsize()

###### 使用指定的尺寸来显示字符串。

**语法**

```javascript
stringObject.fontsize(size)
```

**$\color{red} {注意}$**

size 参数必须是从 1 至 7 的数字。

**例子**

```javascript
var str="Hello world!"
document.write(str.fontsize(1))
document.write(str.fontsize(7)) // 参数从1到7字符串的尺寸越来越大
```

---

# Array

#### push()

###### 向数组的末尾添加一个或更多元素，并返回新的长度。

**语法**

```javascript
arrayObject.push(newelement1,newelement2,....,newelementX)
```

| 参数        | 描述                                 |
| ----------- | ------------------------------------ |
| newelement1 | **必需**。要添加到数组的第一个元素。 |
| newelement2 | **可选**。要添加到数组的第二个元素。 |
| newelementX | **可选**。可添加多个元素。           |

**返回值**

**$\color{fuchsia} {把指定的值添加到数组后的新长度，会改变原数组}$**。push() 方法可把它的参数顺序添加到 arrayObject 的尾部。它直接修改 arrayObject，而不是创建一个新的数组。

**例子**

```javascript
var arr = [11, 77, 33, 55, 66, 44, 22]
console.log(arr.push(99)) // 8
console.log(arr)  //[11, 77, 33, 55, 66, 44, 22, 99]
arr.push(88, 111)
console.log(arr)  // [11, 77, 33, 55, 66, 44, 22, 99, 88, 111]
```

#### pop()

###### 删除并返回数组的最后一个元素

**语法**

```javascript
arrayObject.pop()
```

**返回值**

**$\color{fuchsia} {返回arrayObject 的最后一个元素，会改变原数组}$**。pop() 方法将删除 arrayObject 的最后一个元素，把数组长度减 1，并且返回它删除的元素的值。如果数组已经为空，则 pop() 不改变数组，并返回 undefined 值。

**例子**

```javascript
var arr = [11, 77, 33, 55, 66, 44, 22]
console.log(arr.pop()) // 22
console.log(arr)  // [11, 77, 33, 55, 66, 44]
```

#### indexOf()

###### 查找数组中某一项第一处出现的索引。如果没有匹配项，返回 -1 。

**语法**

```javascript
arrayObject.indexOf(searchvalue,fromindex)
```

| 参数        | 描述                                                                                                                         |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------- |
| searchvalue | **必需**。规定需检索的数组元素。                                                                                             |
| fromindex   | **可选**。规定在数组中开始检索的位置。它的合法取值是 0 到 arrayObject.length - 1。如省略该参数，则将从数组的首元素开始检索。 |

**例子**

```javascript
var arr = [11, 77, 33, 55, 66, 44, 22]
console.log(arr.indexOf(33)) // 2
console.log(arr.indexOf(33, 2)) // 2
console.log(arr.indexOf(33, 3)) // -1
console.log(arr.indexOf(33, -7)) // 2
console.log(arr.indexOf(33, -2)) // -1
```

#### lastIndexOf()

###### 查找并返回数组某一元素最后出现的位置，在数组中的指定位置从后向前搜索。找不到返回-1，区分大小写。

**语法**

```javascript
arrayObject.lastIndexOf(searchvalue,fromindex)
```

| 参数        | 描述                                                                                                                         |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------- |
| searchvalue | **必需**。规定需检索的数组元素。                                                                                             |
| fromindex   | **可选**。规定在数组中开始检索的位置。它的合法取值是 0 到 arrayObject.length - 1。如省略该参数，则将从数组的首元素开始检索。 |

**例子**

```javascript
var arr = [11, 77, 33, 55, 66, 44, 22]
console.log(arr.lastIndexOf(33)) // 2
console.log(arr.lastIndexOf(333)) // -1
console.log(arr.lastIndexOf(33, 4)) // 2
console.log(arr.lastIndexOf(33, -4)) // 2
console.log(arr.lastIndexOf(33, -6)) // -1
```

#### forEach()

###### 调用数组的每个元素，并将元素传递给回调函数。

**语法**

```javascript
arrayObject.forEach(function(currentValue,index,arr){},this);
```

| 参数         | 描述                                                         |
| ------------ | ------------------------------------------------------------ |
| currentValue | **必需**。数组当前遍历的元素，默认从左往右依次获取数组元素。 |
| index        | **可选**。数组当前元素的索引，第一个元素索引为0，依次类推。  |
| arr          | **可选**。当前遍历的数组                                     |
| thisValue    | **可选**。回调函数中this指向。                               |

**返回值**

对数组进行遍历循环，对数组中的每一项运行给定函数，那些已删除或者未初始化的项将被**跳过**（例如在稀疏数组上）。这个方法没有返回值。

**$\color{red} {注意}$**

- `()`的返回值为`undefined`
- `forEach()`对于空数组是**不会执行**回调函数的
- 没有办法中止或者跳出 `forEach()`循环，除了抛出一个异常

**例子**

```javascript
var arr = [11, 77]
let obj = {a: 1}
arr.forEach(function(self, index, arr) {
  console.log(`当前元素为${self}索引为${index},属于数组${arr}`);
  console.log(self + this.a);
}, obj)
arr.forEach(item => {
  console.log(item)
})
console.log(arr)

let arr1 = [1, 2, , 3]
arr1.forEach((item, index) => {
  console.log(`arr1[${index}] = ${item}`)
})
//输出为：
//当前元素为11索引为0,属于数组11,77
//12
//当前元素为77索引为1,属于数组11,77
//78

//11
//77

//[11, 77]

//a[0] = 1
//a[1] = 2
//a[3] = 3
//a[2]被跳过了，因为数组在这个位置没有项（为空）
```

#### map()

###### 通过指定函数处理数组的每个元素，并返回处理后的数组。

**语法**

```javascript
arrayObject.map(function(currentValue, index, arr), thisIndex)
```

| 参数         | 描述                                                             |
| ------------ | ---------------------------------------------------------------- |
| currentValue | **必需**。当前元素的的值。                                       |
| index        | **可选**。当前元素的索引。                                       |
| arr          | **可选**。当前元素属于的数组对象。                               |
| thisValue    | **可选**。对象作为该执行回调时使用，传递给函数，用作"this"的值。 |

**$\color{red} {注意}$**

- `map()`**$\color{fuchsia} {不会对空数组进行检测}$**
- `map()`**$\color{fuchsia} {不会改变原始数组}$**

**例子**

```javascript
let arr = [1, 2, 3, 4, 5];
let obj = {a: 10}
let newArr1 = arr.map((item) => {
  return item * item;
})
console.log(newArr1)  // [1, 4, 9, 16, 25]
let newArr2 = arr.map(function(item) {
  return item * this.a;
}, obj)
console.log(newArr2)  // [10, 20, 30, 40, 50]
console.log(arr)  // [1, 2, 3, 4, 5]
```

#### filter()

###### 返回满足给定条件的数据项组成的新数组，不改变原数组。

**语法**

```javascript
arrayObject.filter(function(currentValue, indedx, arr), thisValue)
```

| 参数         | 描述                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------ |
| currentValue | **必需**。当前元素的值                                                                                             |
| index        | **可选**。当前元素的索引值                                                                                         |
| arr          | **可选**。当前元素属于的数组对象                                                                                   |
| thisValue    | **可选**。对象作为该执行回调时使用，传递给函数，用作 "this" 的值。如果省略了 thisValue ，"this" 的值为 "undefined" |

**$\color{red} {注意}$**

- filter用于对数组进行过滤。
- 它创建一个新数组，新数组中的元素是通过检查指定数组中符合条件的所有元素。
- filter()**$\color{fuchsia} {不会对空数组进行检测、不会改变原始数组。}$**

**例子**

```javascript
let arr = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
let obj = {a: 7}
let arr1 = arr.filter((x, index) => index % 3 === 0 || x >= 8);
console.log(arr1); //[1, 4, 7, 8, 9, 10]
let arr2 = arr.filter(function (item) {
  return item > this.a;
}, obj)
console.log(arr2);  // [8, 9, 10]
console.log(arr);   // [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
```

#### every()

###### 数组的每一项都满足给定条件则返回true。

**语法**

```javascript
arrayObject.every(function(currentValue,index,arr), thisValue)
```

| 参数         | 描述                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------ |
| currentValue | **必需**。当前元素的值                                                                                             |
| index        | **可选**。当前元素的索引值                                                                                         |
| arr          | **可选**。当前元素属于的数组对象                                                                                   |
| thisValue    | **可选**。对象作为该执行回调时使用，传递给函数，用作 "this" 的值。如果省略了 thisValue ，"this" 的值为 "undefined" |

**$\color{red} {注意}$**

**$\color{fuchsia} {every() 不会对空数组进行检测，every()不会改变原数组}$**。

**例子**

```javascript
let arr = [1000, 2000, 3000];
let obj = {a: 500};
let flag1 = arr.every((a, b, c) => a > 2000);
let flag2 = arr.every(function(item) {
  return item > this.a
}, obj)
console.log(flag1);  //false
console.log(flag2);  // true
console.log(arr);   // [1000, 2000, 3000]
```

#### some()

###### 数组中只要有一项满足给定条件则返回true。

**语法**

```javascript
arrayObject.some(function(currentValue,index,arr),thisValue)
```

| 参数         | 描述                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------ |
| currentValue | **必需**。当前元素的值                                                                                             |
| index        | **可选**。当前元素的索引值                                                                                         |
| arr          | **可选**。当前元素属于的数组对象                                                                                   |
| thisValue    | **可选**。对象作为该执行回调时使用，传递给函数，用作 "this" 的值。如果省略了 thisValue ，"this" 的值为 "undefined" |

**$\color{red} {注意}$**

**$\color{fuchsia} {some()不会对空数组进行检测。some() 不会改变原始数组}$**。

**例子**

```javascript
let arr = [1, 2, 3, 4, 5];
let obj = {a: 10}
let arr1 = arr.some(item =>  item < 3);
console.log(arr1); //true
let arr2 = arr.some(function (item) {
  return item > this.a;
}, obj)
console.log(arr2);  // false
console.log(arr);   // [1, 2, 3, 4, 5]
```

#### reduce()

###### 从数组的第一项开始，逐个遍历到最后，归并方法。

**语法**

```javascript
arrayObject.reduce(function(prev, current, currentIndex, arr), initialValue)
```

| 参数         | 描述                                     |
| ------------ | ---------------------------------------- |
| prev         | **必需**。初始值或者计算结束后的返回值。 |
| current      | **必需**。当前元素                       |
| currentIndex | **可选**。当前元素的索引                 |
| arr          | **可选**。当前元素所属的数组对象。       |
| initialValue | **可选**。传递给函数的初始值             |

**返回值**

reduce() 方法接收一个函数作为累加器，数组中的每个值（从左到右）开始缩减，最终计算为一个值。reduce() 对于空数组是不会执行回调函数的。**$\color{fuchsia} {不改变原有数组}$**。

**例子**

```javascript
let arr = [1, 2, 3, 4];
let sum = arr.reduce((prev, current) => prev + current);
let mul = arr.reduce((prev, current) => prev * current);
console.log( sum ); //求和，10
console.log( mul ); //求乘积，24

// 初始值为数值
let initNum = arr.reduce(function (prev, current) {return prev + current}, 10)
console.log(initNum);  // 20

// 初始值为对象
let initObj = arr.reduce(function (prev, current) {
  prev.count = prev.count + current;
  return prev;
}, {count: 20})
console.log(initObj) // {count: 30}

// 初始值为数组
let newstr = arr.reduce(function (prev, current) {
  let obj = {};
  obj[current] = current;
  prev.push(obj);
  return prev;
}, [])
console.log(newstr); // [{1: 1}, {2: 2}, {3: 3}, {4: 4}]
console.log(arr);   // [1, 2, 3, 4]
```

#### reduceRight()

###### 从数组的最后一项开始，向前遍历到第一项，归并方法。

**语法**

```javascript
arrayObject.reduceRight(function(prev, current, currentIndex, arr), initialValue)
```

| 参数         | 描述                                     |
| ------------ | ---------------------------------------- |
| prev         | **必需**。初始值或者计算结束后的返回值。 |
| current      | **必需**。当前元素                       |
| currentIndex | **可选**。当前元素的索引                 |
| arr          | **可选**。当前元素所属的数组对象。       |
| initialValue | **可选**。传递给函数的初始值             |

**返回值**

return出来的结果，**$\color{fuchsia} {不改变原有数组}$**。从右往左对数组的元素进行两两操作，把每次操作的结果当做下次比较的前者，重复这样的操作，直到最后返回一个值。

**例子**

reduceRight()与reduce()遍历方向相反，但是用法相似，详细用法参考reduce()例子。

#### copyWithin()

###### 从数组的指定位置拷贝元素到数组的另一个指定位置中。

**语法**

```javascript
arrayObject.copyWithin(target, start, end)
```

| 参数   | 描述                                                     |
| ------ | -------------------------------------------------------- |
| target | **必需**。复制到指定目标索引位置。                       |
| start  | **必需**。元素复制的起始位置。                           |
| end    | **可选**。停止复制的索引位置 (默认为 arrayObject.length) |

**返回值**

**$\color{fuchsia} {返回一个新数组，会改变原数组}$**。

**例子**

```javascript
// 复制数组的前面两个元素到第三和第四个位置上
let fruits = ["Banana", "Orange", "Apple", "Mango", "Kiwi", "Papaya"];
console.log(fruits.copyWithin(2, 0, 2));  [''Banana'', ''Orange'', ''Banana'', ''Orange'', ''Kiwi'', ''Papaya'']
```

#### fill()

###### 使用一个固定值来替换数组中的元素。

**语法**

```javascript
arrayObject.fill(value, start, end)
```

| 参数  | 描述                                           |
| ----- | ---------------------------------------------- |
| value | **必需**。填充的值。                           |
| start | **可选**。开始填充位置。                       |
| end   | **可选**。停止填充位置 (默认为 _array_.length) |

**返回值**

**$\color{fuchsia} {返回填充后的新数组，会改变原数组}$**。

**例子**

```javascript
let fruits = ["Banana", "Orange", "Apple", "Mango"];
console.log(fruits.fill("Runoob", 2, 4));  // [''Banana'', ''Orange'', ''Runoob'', ''Runoob'']
console.log(fruits);  // // [''Banana'', ''Orange'', ''Runoob'', ''Runoob'']
```

#### find()

###### 返回符合传入测试（函数）条件的数组元素。

**语法**

```javascript
arrayObject.find(function(currentValue, index, arr), thisValue)
```

| 参数         | 描述                                                                                         |
| ------------ | -------------------------------------------------------------------------------------------- |
| currentValue | **必需**。当前元素                                                                           |
| index        | **可选**。当前元素的索引值                                                                   |
| arr          | **可选**。当前元素所属的数组对象                                                             |
| thisValue    | **可选**。 传递给函数的值一般用 "this" 值。如果这个参数为空， "undefined" 会传递给 "this" 值 |

**返回值**

返回通过测试（函数内判断）的数组的第一个元素的值。当数组中的元素在测试条件时返回 _true_ 时, find() 返回符合条件的元素，之后的值不会再调用执行函数。如果没有符合条件的元素返回undefined。**$\color{fuchsia} {find() 对于空数组，函数是不会执行的，且不会改变原数组。}$**

**例子**

```javascript
const arr = [{name:"Jim",age:"20"},{name:"Lily",age:"18"},{name:"Mei",age:"18"},]
let obj = {a: ''Jim''}
let item1 = arr.find(item => item.age === ''18'');
let item2 = arr.find(item => item.age === ''30'');
let item3 = arr.find(function (item) {
  return item.name === this.a;
}, obj)
console.log(item1);  // {name: ''Lily'', age: ''18''}
console.log(item2);  // undefined
console.log(item3); // {name: ''Jim'', age: ''20''}
console.log(arr); // [{name:"Jim",age:"20"},{name:"Lily",age:"18"},{name:"Mei",age:"18"},]
```

#### findindex()

###### 返回符合传入测试（函数）条件的数组元素索引。

**语法**

```javascript
arrayObject.findIndex(function(currentValue, index, arr), thisValue)
```

| 参数         | 描述                                                                                         |
| ------------ | -------------------------------------------------------------------------------------------- |
| currentValue | **必需**。当前元素                                                                           |
| index        | **可选**。当前元素的索引                                                                     |
| arr          | **可选**。当前元素所属的数组对象                                                             |
| thisValue    | **可选**。 传递给函数的值一般用 "this" 值。如果这个参数为空， "undefined" 会传递给 "this" 值 |

**返回值**

返回传入一个测试条件(函数)符合条件的数组第一个元素位置。**$\color{fuchsia}{findIndex() 对于空数组，函数是不会执行的，且不会改变原数组。}$**当数组中的元素在测试条件时返回 _true_ 时, findIndex() 返回符合条件的元素的索引位置，之后的值不会再调用执行函数。如果没有符合条件的元素返回 -1。

**例子**

```javascript
const arr = [{name:"Jim",age:"20"},{name:"Lily",age:"18"},{name:"Mei",age:"18"},]
let obj = {a: ''Jim''}
let item1 = arr.findIndex(item => item.age === ''18'');
let item2 = arr.findIndex(item => item.age === ''30'');
let item3 = arr.findIndex(function (item) {
  return item.name === this.a;
}, obj)
console.log(item1);  // 1
console.log(item2);  // -1
console.log(item3); // 0
console.log(arr); // [{name:"Jim",age:"20"},{name:"Lily",age:"18"},{name:"Mei",age:"18"},]
```

#### from()

###### 通过给定的对象中创建一个数组。

**语法**

```javascript
arrayObject.from(object, mapFunction, thisValue)
```

| 参数        | 描述                                            |
| ----------- | ----------------------------------------------- |
| object      | **必需**，要转换为数组的对象。                  |
| mapFunction | **可选**，数组中每个元素要调用的函数。          |
| thisValue   | **可选**，映射函数(mapFunction)中的 this 对象。 |

**例子**

```javascript
let arr1 = Array.from([1, 2, 3], x => x * 10);
let obj = {a: 10}
console.log(arr1)  // [10, 20, 30]
let arr2 = Array.from([1, 2, 3], function (x) {
  return x + this.a;
}, obj);
console.log(arr2);  // [11, 12, 13]
```

#### includes()

###### 判断一个数组是否包含一个指定的值，如果是返回 true，否则false。

**语法**

```javascript
arrayObject.includes(searchElement)
arrayObject.includes(searchElement, fromIndex)
```

| 参数          | 描述                                                                                                                   |
| ------------- | ---------------------------------------------------------------------------------------------------------------------- |
| searchElement | **必需**。需要查找的元素值。                                                                                           |
| fromIndex     | **可选**。从该索引处开始查找 searchElement。如果为负值，则按升序从 array.length + fromIndex 的索引开始搜索。默认为 0。 |

**返回值**

如果找到指定值返回 true，否则返回 false。

**$\color{red} {注意}$**

如果fromIndex 大于等于数组长度 ，则返回 false ，该数组不会被搜索。如果 fromIndex 为负值，计算出的索引将作为开始搜索searchElement的位置。如果计算出的索引小于 0，则整个数组都会被搜索。

**例子**

```javascript
var arr = [''a'', ''b'', ''c''];
arr.includes(''c'', 3);   //false
// 数组长度是3
// fromIndex 是 -100
// computed index 是 3 + (-100) = -97
arr.includes(''a'', -100); // true
```

#### isArray()

###### 判断对象是否为数组。

**语法**

```javascript
Array.isArray(obj)
```

| 参数 | 描述                     |
| ---- | ------------------------ |
| obj  | **必需**，要判断的对象。 |

**返回值**

如果对象是数组返回 true，否则返回 false。

**例子**

```javascript
let fruits = ["Banana", "Orange", "Apple", "Mango"];
console.log(Array.isArray(fruits)); // true
```

#### join()

###### 把数组的所有元素放入一个字符串。元素通过指定的分隔符进行分隔。

**语法**

```javascript
arrayObject.join(separator)
```

| 参数      | 描述                                                             |
| --------- | ---------------------------------------------------------------- |
| separator | 可选。指定要使用的分隔符。如果省略该参数，则使用逗号作为分隔符。 |

**返回值**

返回一个字符串。该字符串是通过把 arrayObject 的每个元素转换为字符串，然后把这些字符串连接起来，在两个元素之间插入 _separator_ 字符串而生成的。

**例子**

```javascript
let fruits = ["Banana", "Orange", "Apple", "Mango"];
console.log(fruits.join()); // Banana,Orange,Apple,Mango
console.log(fruits.join("-"));  // Banana-Orange-Apple-Mango
console.log(fruits);  // [''Banana'', ''Orange'', ''Apple'', ''Mango'']
```

#### toString()

###### 把数组转换为字符串，并返回结果。

**语法**

```javascript
arrayObject.toString()
```

**返回值**

arrayObject 的字符串表示。返回值与没有参数的 join() 方法返回的字符串相同。

**$\color{red} {注意}$**

当数组用于字符串环境时，JavaScript 会调用这一方法将数组自动转换成字符串。但是在某些情况下，需要显式地调用该方法。

**例子**

```javascript
let fruits = ["Banana", "Orange", "Apple", "Mango"];
console.log(fruits.toString()); // Banana,Orange,Apple,Mango
console.log(fruits);  // [''Banana'', ''Orange'', ''Apple'', ''Mango'']
```

#### shift()

###### 删除并返回数组的第一个元素。

**语法**

```javascript
arrayObject.shift()
```

**返回值**

返回数组原来的第一个元素的值。该方法**$\color{fuchsia}{会改变原数组以及原数组的长度。}$**

**例子**

```javascript
let fruits = ["Banana", "Orange", "Apple", "Mango"];
console.log(fruits.shift()); // Banana
console.log(fruits);  // [''Orange'', ''Apple'', ''Mango'']
```

#### unshift()

###### 向数组的开头添加一个或更多元素，并返回新的长度。

**语法**

```javascript
arrayObject.unshift(newelement1,newelement2,....,newelementX)
```

| 参数        | 描述                               |
| ----------- | ---------------------------------- |
| newelement1 | **必需**。向数组添加的第一个元素。 |
| newelement2 | **可选**。向数组添加的第二个元素。 |
| newelementX | **可选**。可添加若干个元素。       |

**返回值**

返回arrayObject 的新长度。**$\color{fuchsia}{会改变原数组。}$**

**例子**

```javascript
let fruits = ["Banana", "Orange", "Apple", "Mango"];
console.log(fruits.unshift(''pink'', ''red'')); // 6
console.log(fruits);  // [''pink'', ''red'', ''Banana'', ''Orange'', ''Apple'', ''Mango'']
```

#### slice()

###### 从某个已有的数组返回选定的元素。

**语法**

```javascript
arrayObject.slice(start,end)
```

| 参数  | 描述                                                                                                                                                                                              |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| start | **必需**。规定从何处开始选取。如果是负数，那么它规定从数组尾部开始算起的位置。也就是说，-1 指最后一个元素，-2 指倒数第二个元素，以此类推。                                                        |
| end   | **可选**。规定从何处结束选取。该参数是数组片断结束处的数组下标。如果没有指定该参数，那么切分的数组包含从 start 到数组结束的所有元素。如果这个参数是负数，那么它规定的是从数组尾部开始算起的元素。 |

**返回值**

**$\color{fuchsia}{返回一个新的数组，不会修改原数组}$**，包含从 start 到 end （不包括该元素）的 arrayObject 中的元素。

**例子**

```javascript
let fruits = ["Banana", "Orange", "Apple", "Mango", "pink"];
console.log(fruits.slice(1, 3)); // ["Orange", "Apple"]
console.log(fruits.slice(3, 1));  // []
console.log(fruits.slice(-3, -1));  // [''Apple'', ''Mango'']
console.log(fruits.slice(1, -1));  // [''Orange'', ''Apple'', ''Mango'']
console.log(fruits.slice(-2, 4));  // [''Mango'']
console.log(fruits);  // [''Banana'', ''Orange'', ''Apple'', ''Mango'', ''pink'']
```

#### splice()

###### 删除元素，并向数组添加新元素。

**语法**

```javascript
arrayObject.splice(index,howmany,item1,.....,itemX)
```

| 参数              | 描述                                                                      |
| ----------------- | ------------------------------------------------------------------------- |
| index             | **必需**。整数，规定添加/删除项目的位置，使用负数可从数组结尾处规定位置。 |
| howmany           | **必需**。要删除的项目数量。如果设置为 0，则不会删除项目。                |
| item1, ..., itemX | **可选**。向数组添加的新项目。                                            |

**返回值**

**$\color{fuchsia}{返回的是含有被删除的元素的数组，会改变原数组。}$**splice() 方法可删除从 index 处开始的零个或多个元素，并且用参数列表中声明的一个或多个值来替换那些被删除的元素。

**例子**

```javascript
let arr1 = ["Banana", "Orange", "Apple", "Mango", "pink", "red"];
console.log(arr1.splice(1, 2)); // [''Orange'', ''Apple'']
console.log(arr1);  // [''Banana'', ''Mango'', ''pink'', ''red'']

let arr2 = ["one", "two", "three", "four", "five", "six"];
console.log(arr2.splice(-2, 3));  // [''five'', ''six'']
console.log(arr2);  // [''one'', ''two'', ''three'', ''four'']

let arr3 = [1, 2, 3, 4, 5, 6];
console.log(arr3.splice(2, 0)); // []
console.log(arr3);  // [1, 2, 3, 4, 5, 6]

let arr4 = ["壹", "贰", "叁", "肆", "伍", "陆"];
console.log(arr4.splice(2, 2, "a", "b")); // [''叁'', ''肆'']
console.log(arr4);  // [''壹'', ''贰'', ''a'', ''b'', ''伍'', ''陆'']

let arr5 = ["一", "二", "三", "四", "五", "六"];
console.log(arr5.splice(2, 2, "a")); // [''三'', ''四'']
console.log(arr5);  // [''一'', ''二'', ''a'', ''五'', ''六'']

let arr6 = ["赵", "钱", "孙", "李", "陈", "王"];
console.log(arr6.splice(2, 2, "a", "b", "c", "d")); // [''孙'', ''李'']
console.log(arr6);  // [''赵'', ''钱'', ''a'', ''b'', ''c'', ''d'', ''陈'', ''王'']
```

#### concat()

###### 连接两个或更多的数组，并返回结果。

**语法**

```javascript
arrayObject.concat(arrayX,arrayX,......,arrayX)
```

| 参数   | 描述                                                               |
| ------ | ------------------------------------------------------------------ |
| arrayX | **必需**。该参数可以是具体的值，也可以是数组对象。可以是任意多个。 |

**返回值**

**$\color{fuchsia}{返回一个新的数组，不会改变现有的数组。}$**该数组是通过把所有 arrayX 参数添加到 arrayObject 中生成的。如果要进行 concat() 操作的参数是数组，那么添加的是数组中的元素，而不是数组。

**例子**

```javascript
let arr1 = ["Banana", "Orange", "Apple"];
let arr2 = ["red", "green", "blue"];
console.log(arr1.concat(arr2)); //  [''Banana'', ''Orange'', ''Apple'', ''red'', ''green'', ''blue'']
console.log(arr1.concat("pink", "white"));  // [''Banana'', ''Orange'', ''Apple'', ''pink'', ''white'']
console.log(arr1.concat({color: "black"})); // [''Banana'', ''Orange'', ''Apple'', {color: "black"}]
console.log(arr1);  // ["Banana", "Orange", "Apple"]
console.log(arr2);  // ["red", "green", "blue"]
```

#### reverse()

###### 颠倒数组中元素的顺序。

**语法**

```javascript
arrayObject.reverse()
```

**返回值**

返回一个与原数组排序相反的数组，**$\color{fuchsia}{会改变原来的数组。}$**

**例子**

```javascript
let arr = ["Banana", "Orange", "Apple"];
console.log(arr.reverse()); // [''Apple'', ''Orange'', ''Banana'']
console.log(arr); // [''Apple'', ''Orange'', ''Banana'']
```

#### sort()

###### 对数组的元素进行排序。

**语法**

```javascript
arrayObject.sort(sortby)
```

| 参数   | 描述                                 |
| ------ | ------------------------------------ |
| sortby | **可选**。规定排序顺序。必须是函数。 |

**返回值**

如果调用该方法时没有使用参数，将按字母顺序对数组中的元素进行排序，说得更精确点，是按照字符编码的顺序进行排序。要实现这一点，首先应把数组的元素都转换成字符串（如有必要），以便进行比较。

如果想按照其他标准进行排序，就需要提供比较函数，该函数要比较两个值，然后返回一个用于说明这两个值的相对顺序的数字。比较函数应该具有两个参数 a 和 b，其返回值如下：

- 若 a 小于 b，在排序后的数组中 a 应该出现在 b 之前，则返回一个小于 0 的值。
- 若 a 等于 b，则返回 0。
- 若 a 大于 b，则返回一个大于 0 的值。

**例子**

```javascript
let arr1 = [1, 64, 9, 6];
arr1.sort(function(a, b) {
  return b - a;      // 降序
});
console.log(arr1); // [64, 9, 6, 1]

let arr2 = [''d'', ''a'', ''u'', ''o'', ''e''];
arr2.sort((a, b) => a-b);
console.log(arr2);  // [''d'', ''a'', ''u'', ''o'', ''e'']

let arr3 = [110, 64, 9, 16];
arr3.sort((a, b) => a-b); // // 升序
console.log(arr3);  // [9, 16, 64, 110]

let arr4 = [11, 64, 29, 16];
arr4.sort();
console.log(arr4);  // [11, 16, 29, 64]
```

# Object

#### Object.keys()

###### 获取对象的可遍历属性(键)。

**语法**

```javascript
Object.keys(obj)
```

| 参数 | 描述                         |
| ---- | ---------------------------- |
| obj  | **必需**。指代某个对象实例。 |

**返回值**

返回对象的可遍历属性(键)组成的数组。

**例子**

```javascript
let obj = {
  name: ''lemon'',
  age: 18,
  sex: ''男'',
  hobby: ''basketball''
}
console.log(Object.keys(obj));  // [''name'', ''age'', ''sex'', ''hobby'']
```

#### Object.values()

###### 获取对象的可遍历属性值(值)。

**语法**

```javascript
Object.values(obj)
```

| 参数 | 描述                                                                      |
| ---- | ------------------------------------------------------------------------- |
| obj  | **必需**。指代某个对象实例；当obj为字符串时，会返回各个字符组成的一个数组 |

**返回值**

返回对象的可遍历属性值(值)组成的数组。

**例子**

```javascript
let obj = {
  name: ''lemon'',
  age: 18,
  sex: ''男'',
  hobby: ''basketball''
}
console.log(Object.values(obj));  // [''lemon'', 18, ''男'', ''basketball'']

let str = ''lemon'';
console.log(Object.values(str));  // [''l'', ''e'', ''m'', ''o'', ''n'']
```

#### Object.entries()

###### 获取对象的可遍历键值对。

**语法**

```javascript
Object.entries(obj)
```

| 参数 | 描述                       |
| ---- | -------------------------- |
| obj  | **必需**。指代某个对象实例 |

**返回值**

返回对象的可遍历键值对组成的数组。

**例子**

```javascript
let obj = {
  name: ''lemon'',
  age: 18,
  sex: ''男'',
  hobby: ''basketball''
}
console.log(Object.entries(obj));  // [[''name'', ''lemon''], [''age'', 18], [''sex'', ''男''], [''hobby'', ''basketball'']]
```

#### Object.assign()

###### 用于将所有可枚举属性的值从一个或多个源对象复制到目标对象。

**语法**

```javascript
Object.assign(targetObject,object1,object2...)
```

| 参数               | 描述           |
| ------------------ | -------------- |
| targetObject       | 目标对象       |
| object1,object2... | 被复制的源对象 |

**返回值**

返回增加值以后的目标对象。

**例子**

```javascript
const obj1={a:1,b:2};
const obj2={c:3,d:4};
const obj=Object.assign(obj1,obj2);
console.log(obj);        // {a: 1, b: 2, c: 3, d: 4}
console.log(obj===obj1); // true
```

#### Object.is()

###### 判断两个值是否是相同的值。

**语法**

```javascript
Object.is(val1,val2)
```

| 参数       | 描述         |
| ---------- | ------------ |
| val1，val2 | 需要比较的值 |

**返回值**

比较结果的布尔值。

**例子**

```javascript
const obj1={a:1,b:2};
const obj2={c:3,d:4};
const obj=Object.assign(obj1,obj2);
console.log(obj);        // {a: 1, b: 2, c: 3, d: 4}
console.log(obj===obj1); // true
```

#### Object.defineProperty()

###### 定义新属性或修改原有的属性。

**语法**

```javascript
Object.defineProperty(obj, prop, descriptor)
```

| 参数       | 描述                                                                                                                              |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------- |
| obj        | 要定义属性的对象。                                                                                                                |
| prop       | 要定义或修改的属性的名称或 [`Symbol`](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Reference/Global_Objects/Symbol) 。 |
| descriptor | 要定义或修改的属性描述符。                                                                                                        |

**返回值**

被传递给函数的对象。

**例子**

```javascript
var obj = {
  id: 1,
  pname: ''小米'',
  price: 1999
};
Object.defineProperty(obj, ''address'', {
  value: ''中国山东蓝翔技校xx单元'',
  // 如果只为false 不允许修改这个属性值 默认值也是false
  writable: false,
  // enumerable 如果值为false 则不允许遍历, 默认的值是 false
  enumerable: false,
  // configurable 如果为false 则不允许删除这个属性 不允许在修改第三个参数里面的特性 默认为false
  configurable: false
});
console.log(obj);  // {id: 1, pname: "小米", price: 1999, address: "中国山东蓝翔技校xx单元"}
console.log(Object.keys(obj));	// ["id", "pname", "price"]

delete obj.address;
console.log(obj);	// {id: 1, pname: "小米", price: 1999, address: "中国山东蓝翔技校xx单元"}

delete obj.pname;
console.log(obj); // {id: 1, price: 1999, address: ''中国山东蓝翔技校xx单元''}
```', 'https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg@master/blog/coverImage/7817ed63-a0ea-4f68-95c8-a67791783eb7.png', 18, 1, 0, '2026-03-02 17:26:59', '2026-03-03 16:52:28')
ON CONFLICT DO NOTHING;

INSERT INTO "articles" ("id", "user_id", "category_id", "title", "summary", "content", "cover_image", "view_count", "favorite_count", "comment_count", "created_at", "updated_at") VALUES
  (2, 1, 1, 'Git基本介绍与使用', '本文从 Git 核心原理、基础命令、分支管理、远程协作到冲突解决与实用技巧，系统讲解 Git 的安装、使用流程与最佳实践，帮助开发者从零掌握版本控制工具，高效完成代码管理与团队协作。', '# Git详细介绍与使用

## 01 【版本控制和Git的安装介绍】

工程设计领域中，使用“版本控制”管理工程蓝图的设计过程。在 IT 开发中也可以使用版本控制思想管理代码的版本迭代。

### 1.目的

协同修改：支持在服务器对同一个文件多人协同地修改；
数据备份：同时保存目录及文件的当前状态与每次提交时的历史状态；
版本管理：不保存版本间的重复数据以节约存储空间；

> 为此，SVN 和 Git 分别采用增量式管理 和文件系统快照 的方式。

权限控制：对团队协作者进行权限控制（SVN 和 Git 共有）；审核团队外开发者贡献的代码（Git 独有）；
历史记录：查看修改者、修改时间、修改内容、日志信息等项目；将本地文件恢复到某一指定的历史状态；
分支管理：允许开发团队同时优雅地推进多条生产线任务，提高效率。

### 2. 工具

版本控制工具是版本控制思想的实现。

#### 2.1 集中式版本控制工具

如：CVS、SVN、VSS 等。

- 仅云端库有版本历史记录，本地库仅有最新的版本；
- 无法完全避免单点故障的问题。

> 单点故障：一个主机连接多个处理节点，主节点负责分发任务，而子节点负责处理业务，当主节点发生故障时，会导致整个系统发故障。

![image-20220827211244519](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031347701.png)

![image-20220827211204909](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031346114.png)

#### 2.2 分布式版本控制工具

如：Git、Mercurial、Bazaar、Darcs 等。

- 云端库和本地库都会为各个版本历史记录存档；
- 从根本上避免了单点故障。

![image-20220827211230657](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031347029.png)

### 3.Git 简介

#### 3.2 Git：分布式版本控制系统

Git是分布式版本控制系统，那么它就没有中央服务器的，每个人的电脑就是一个完整的版本库，这样，工作的时候就不需要联网了，因为版本都是在自己的电脑上。既然每个人的电脑都有一个完整的版本库，那多个人如何协作呢？比如说自己在电脑上改了文件A，其他人也在电脑上改了文件A，这时，你们两之间只需把各自的修改推送给对方，就可以互相看到对方的修改了。

下图就是分布式版本控制工具管理方式：

![image-20221006131925125](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031347578.png)

仓库（版本库）：相当于一个专门用来存放代码的目录。这个目录里面的所有文件都可以Git管理，每个文件的增删改查都能被Git跟踪到

#### 3.2 发展史

![image-20220827211720552](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031348608.png)

#### 3.3 优势

- 大部分操作在本地完成，不需要联网；
- 完整性保证；
- 尽可能添加数据，而不是删除或修改数据；
- 分支操作非常快捷流畅；
- 与 Linux 命令全面兼容。

### 4.Git 软件的安装

从 https://git-scm.com/downloads 下载对应操作系统的二进制可执行文件。

> 直接下一步的过程就不介绍了

1.安装到无空格的英文路径下（这是软件安装过程中的规范，防止因程序的不健壮而引发未知错误）；

![image-20220827211905363](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031348979.png)

2.选择需要安装的组件；

![image-20220827211916721](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031348483.png)

3.选择 [Visual Studio Code](https://code.visualstudio.com/) 用于 Git 的默认文本编辑器；

![image-20220827212000737](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031348369.png)

4.设置在执行`git init`命令后，由 Git 自行定义新存储库的初始分支名称——`master`；

![image-20220827212024257](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031349886.png)

5.设置PATH环境变量——保持默认；

![image-20220827212111362](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031349215.png)

6.选用内置的 OpenSSH 作为 SSH 可执行文件；

![image-20220827212130586](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031349729.png)

7.选择 OpenSSL 库作为 HTTPS 传输端；

![image-20220827212142376](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031350396.png)

8.使用默认配置转换文本文件中的行尾；

![image-20220827212154165](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031350844.png)

9.使用默认配置，选用 MinTTY 作为 Git Bash 的终端；

![image-20220827212206242](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031350064.png)

10.对于执行git pull命令后的行为保持默认；

![image-20220827212223848](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031350825.png)

11.选用默认的授权助手；

![image-20220827212233762](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031350620.png)

12.其他杂项设置；

![image-20220827212247326](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031351226.png)

13.保持对实验性选项的禁用后安装 (Install)；

![image-20220827212312589](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031351260.png)

## 02 【本地库操作】

### 1.git的结构

![image-20221006131836575](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031353113.png)

![image-20220827212525927](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031353910.png)

### 2.Git 远程库——代码托管中心

#### 2.1 git工作流程

代码托管中心用于维护 Git 的远程库。包括在局域网环境下搭建的 GitLab 服务器，以及在外网环境下的 [GitHub](https://github.com/) 和 [Gitee (码云)](https://gitee.com/)。

一般工作流程如下：

1．从远程仓库中克隆 Git 资源作为本地仓库。

2．从本地仓库中checkout代码然后进行代码修改

3．在提交前先将代码提交到暂存区。

4．提交修改。提交到本地仓库。本地仓库中保存修改的各个历史版本。

5．在修改完成后，需要和团队成员共享代码时，可以将代码push到远程仓库。

**团队内部协作**

![image-20220827212710234](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031353180.png)

**跨团队协作**

![image-20220827212722660](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031353144.png)

#### 2.2 Github:开源社区

**Github线上仓库结构介绍**

![image-20221006132339079](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031353606.png)

**Github Issues**

==作用==：发现代码BUG，但是目前没有成型代码，需要讨论时用；或者使用开源项目出现问题时使用

**fork与git clone的区别**

1.区别

git clone 是在自己电脑直接敲命令，结果是将github仓库中的项目克隆到自己本地电脑中了(就是下载过来)

fork是直接访问github网站，在项目页面中点击fork，然后自己github项目中就会多出一个复制的项目

2.用法

如果我们想要修改他人github项目的话，我们直接git clone代码到本地是不能push的，所以我们使用fork，先把代码复制到自己的github仓库，然后git clone到本地修改，然后在提交push（这里的push是push到自己github仓库了，我们自己的github仓库中的代码是fork源的一个分支），这时候我们想要把修改的代码提交给他人的话，就可以在自己github上pull requests，等其他人看到后就可以把代码做一个合并

### 3.初始化配置

以本地计算机的`G:\Desktop\git`的工作目录，在其中新建一个项目文件夹`git_demo`后打开。

执行`git init`对git存储库初始化

<img src="https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031354921.png" style="zoom:150%;" />

查看`.git`文件夹中的信息

![](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031354984.png)

文件`./.git/config`用于记录该本地库的配置信息。

**注意：.git 目录中存放的是本地库相关的子目录和文件，不要删除，也不要胡 乱修改。**

#### 3.1 设置签名

签名由`user. name `(用户名)和`user. email `(Email地址)组成，用于对不同开发者的身份作区分，包括项目/仓库级别、系统用户级别。

> 这里设置的签名和登录远程库(代码托管中心)的账号、密码没有任何关系。
> 项目/仓库级别与系统用户级别必须有一个设置生效。

##### 3.1.1 项目/仓库级别

> 具有更高的优先级签名;
> 各个本地库的签名信息相互独立，互不干扰。

```python
git config user.name "dselegent"
git config user.email dselegent@qq.com
```

<img src="https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031354066.png" style="zoom:80%;" />

配置文件的修改保存在：`<Project>/.git/config`文件中。

![image-20220827214121295](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031354255.png)

##### 3.1.2 系统用户级别

> 若未设置项目/仓库级别的签名时，使用用户级别的签名。

```python
git config --global user.name "dselegent"
git config --global user.email dselegent@qq.com
```

配置文件的修改保存在：`~/.gitconfig`文件中。

![image-20220827214440210](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031354566.png)

**级别优先级**

- 就近原则：项目级别优先于系统用户级别，二者都有时采用项目级别 的签名
- 如果只有系统用户级别的签名，就以系统用户级别的签名为准
- 二者都没有不允许

#### 3.2 配置编辑器

使用命令`git config [--global | --system] core.editor [...]`为 Git 的配置编辑器。

#### 3.3 配置信息

使用命令`git config --list`查看 Git 的配置信息。

![image-20220827214826684](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031354747.png)

### 4.版本控制

#### 4.1 在项目中新建文件

在`G:\Desktop\git`中新建文件`test1.txt`后打开。

![](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031355168.png)

```tex
hello git!
```

##### 4.1.1 查看状态

使用`git status`查看工作区、暂存区状态

![image-20211126104411928](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031355600.png)

> 对于master分支，本地库暂未有任何被提交的内容、暂存区亦未有任何可提交的内容(可用`git add`命令追踪新建的文件)， 存在未追踪的文件`test1.txt` (可用`git add <file>...` 命令将文件载入暂存
> 区以待提交)。

##### 4.1.2 添加到暂存区

用`git add test1`命令将文件`test1.txt`添加到暂存区。

> 警告：此时根据转换文本文件行尾换行的配置，默认按照Windows风格检出后用Unix的风格替换提交(将LF转换为CRLF) ，本地工作目录不受这一替换的影响。

![](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031355482.png)

对于`master`分支，本地库暂未有任何被提交的内容、暂存区有以下新文件的改变可被提交:`test1.txt` (可用`git rm --cached <fi1e>... `命令将文件撤出暂存区)。

> 从暂存区撤出文件的命令不会影响工作区的文件。

> `touch 文件名` 创建文件
>
> `git add 文件名` 将文件添加到暂存区
>
> `git add 文件名1 文件名2 文件名3` 将多个文件添加到暂存区
>
> `git add .` 添加当前目录下的文件到缓存区，注意有空格在.前面

##### 4.1.3 提交到本地库

用`git commit test1 -m ''first commit''`命令将文件`test1.txt`提交到本地库。

![](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031355643.png)

> 在`master`分支上创建了一个根提交(ID号:`da56888`) 。注释内容为: `first commit` 。这次提交修改/新建了1个文件,插入了1行内容。

> 对于`master`分支，暂存区暂未有任何可提交的内容，工作目录的文件系统树完全一致。

#### 4.2 修改文件内容

对文件`test.txt`做出 1 处修改后保存：

```tex
hello git!
second
```

##### 4.2.1 查看状态

<img src="https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031356213.png" style="zoom:150%;" />

> 对于`master`分支，存在未暂存的修改: test1.txt (可用`git add <file>... `命令将文件更新到
> 暂存区以待提交或用`git restore <file>... `命令丢弃工作目录的更改)。暂存区没有可提交的修改(可用`git add `命令将修改添加到暂存区或用`git commit -a `将修改暂存后立即提交)。

##### 4.2.2 添加到暂存区

![image-20220827215839107](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031356351.png)

##### 4.2.3 提交修改到本地库

使用`git commit text -m "My second commit”`命令提交修改到本地库，而不必单独用编辑器注释修改。

![image-20220827220146316](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031356214.png)

#### 4.3 查看提交的版本记录

![image-20220827220308190](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031356159.png)

每一个提交记录(`commit`)都有一个hash值作为提交记录的键，与提交人、提交时间以及提交注释对应。在当前的版本中，有`(HEAD -> master)`的标记，即用HEAD指针指向当前版本。

> 版本间的切换通过移动`HEAD`指针完成。

若日志信息太多，可用`空格键`向下翻页、`b`键向上翻页、`q`键退出。

- 可用`git 1og --pretty=oneline `命令以每个提交历史仅占1行的方式显示日志;

- 可用`git 1og --oneline`命令显示更简略的日志信息，此时只截取显示40位hash值的前7位;

- 可用`git reflog` 命令显示带HEAD指针移动次数的简略信息。.

> `git reflog`命令可显示HEAD指针前后的全部提交日志;其他日志查看命令只显示从当前版本往后的提交日志。

```tex
DS@DS MINGW64 /g/Desktop/git/git_demo (master)
$ git log --pretty=oneline
a087691b1b36033551860de2923512caaa593b06 (HEAD -> master) My second commit
da568881807198113fa60debe615bcd0cc7834e1 first commit

DS@DS MINGW64 /g/Desktop/git/git_demo (master)
$ git log --oneline
a087691 (HEAD -> master) My second commit
da56888 first commit

DS@DS MINGW64 /g/Desktop/git/git_demo (master)
$ git reflog
a087691 (HEAD -> master) HEAD@{0}: commit: My second commit
da56888 HEAD@{1}: commit (initial): first commit
```

#### 4.4 版本的切换

版本前进后退的本质是`HEAD`指针的位置的移动。

##### 4.4.1 版本的直达

使用`git reset --hard <hash_len_7>`命令。

![](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031356348.png)

##### 4.4.2 版本后退

**方法一**

使用`git reset --hard HEAD[^...]`执行版本的后退（每个^符号后退 1 版，不加^符号则恢复成当前指针所指位置的状态）。

git reset --hard HEAD^ 表示回退一个版本

git reset --hard HEAD^^ 表示回退两个版本

git reset --hard HEAD^^^ 表示回退三个版本

git reset --hard HEAD^^^^ 表示回退四个版本

![image-20220827221518210](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031356434.png)

**方法二**

使用`git reset --hard HEAD~[NumberOfSteps]`执行版本的前进（~符号后的数字注明了连续后退的步数）。

git reset --hard~3 表示回退三个版本

![image-20220827222013161](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031357309.png)

> 做了第三次提交之后才回退版本

##### 4.4.3 reset 命令的 3 个参数

> 使用`git help <command>`命令用浏览器查看特定命令的本地帮助文件，如`git help reset`。

**--soft**
仅在本地库移动HEAD指针。

![image-20220827222244789](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031357308.png)

**--mixed**

在本地库移动HEAD指针，且重置暂存区。

![image-20220827222307688](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031357175.png)

**--hard**

在本地库移动HEAD指针，且重置暂存区和工作区。

![image-20220827222526891](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031357008.png)

#### 4.5 文件的删除与找回

前提：文件存在时的状态提交到了本地库。
核心：1.文件删除前已提交到本地库：`git reset --hard <HistoricalRecords>` 2.文件删除前未提交到本地库：`git reset --hard HEAD`。

##### 4.5.1 创建待删除文件

创建`test2.txt`文件，并写入一行内容：test2。

添加到暂存区后提交：

![image-20220827222902821](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031357535.png)

##### 4.5.2 删除文件

**删除文件**

> `rm -rf 文件名` 通知要删除某文件
>
> `git rm 文件名` 删除缓存区的该文件
>
> `git reset .` 清空暂存区所有文件
>
> `git commit -m"注释"` 将仓库文件删除

使用`rm test2.txt`命令删除test2.txt文件。

![image-20220827223002700](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031357781.png)

**删除后的状态**

![image-20220827223027325](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031358878.png)

**暂存并提交**

![image-20220827223136817](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031358988.png)

##### 4.5.3 找回文件

将版本回退到删除文件前的那个版本，即可完成对文件的找回。

![image-20220827224402028](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031358226.png)

> 若文件的删除变化只添加 (add) 到了暂存区而未提交 (commit) 到本地库，则可使用git reset --hard HEAD命令找回文件。

#### 4.6 文件差异性比较

对于test1.txt文件，修改前：

![image-20220827224506801](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031358205.png)

修改后：

![image-20220827224545434](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031359547.png)

- 使用`git diff <filename>`命令默认用于当前文件与暂存区对应文件的差异比较：

- 若使用`git diff <hash_len_7|HEAD|HEAD^[^...]> <filename>`命令，则可用于当前文件与特定历史版本或已暂存前文件的差异比较。
- 使用不带文件名的diff命令则可比较工作区的所有文件。

![image-20220827224705855](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031359649.png)

#### 4.7 分支管理

Git 分支是由指针管理起来的，可以快速创建、切换、合并与删除，适用于大型项目的开发。在分支上开发，调试后合并到主分支的策略使每个人的开发模块式相互独立不影响到其他人。1.主分支（默认的`master`分支）只用来发布重大版本更新（各版本可以有不同的标签以便于查找）；2.日常开发应该在其他分支上完成，如`develop`；3.对于新增功能 (`feature`) 、用于预发布 (`release`) 、Bug 修复 (`bug/hot_fix`) 的临时性分支，应在使用完毕后及时删除，以免分支的混乱。4.多人开发时，可分别创建自己专属的分支，当阶段性工作完成后应该合并到上级分支。

![image-20220827224809698](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031359979.png)

##### 4.7.1 创建分支

使用`git branch <BranchName>`命令创建名为`<BranchName>`的新分支，如`git branch hot_fix`。

##### 4.7.2 查看分支

使用`git branch -v`命令可查看分支的详细 (verbose) 信息（哈希值和名称）。

![image-20220827224931315](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031359844.png)

> 列出全部分支后，分支名称前以星号\*标注的是当前分支。
> 当前分支已在各命令行的括号()中提及。

##### 4.7.3 切换分支

使用`git checkout <BranchName>`切换到指定分支，如`git checkout hot_fix`。

![image-20220827225046032](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031359996.png)

##### 4.7.4 合并分支

在`hot_fix`分支中产生修改：

![image-20220827225236563](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031400925.png)

使用`git checkout master`命令切换到接受合并的分支后，在使用`git merge <BranchName>`命令合并分支：

![image-20220827225451370](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031400010.png)

##### 4.7.5 分支合并的冲突产生

分支的同一位置同时发生不同的修改时，将在相互合并分支时产生冲突。需要执行手动的冲突解决。
在`hot_fix`分支上修改，添加到暂存区后提交：

![image-20220827225832007](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031400428.png)

在`master`分支中的同一位置做出不同的修改，添加到暂存区后提交

![image-20220827230801336](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031400775.png)

并尝试将`hot_fix`合并到`master`：

![image-20220827230808987](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031401048.png)

> 自动合并失败；需要手动修复冲突，然后提交结果。

##### 4.7.6 分支合并的冲突解决

![image-20220827230851233](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031401411.png)

> 不同于 SVN，Git 产生冲突后，不会产生新的额外文件。

对于产生冲突的文件，Git 会在冲突发生出做出特定的标记：

![image-20220827230923330](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031401738.png)

```bash
hello git!
ds
<<<<<<< HEAD         ---
hot_fix2:master		 --- 这是当前分支的内容
=======
hot_fix2			---
>>>>>>> hot_fix		 --- 这是用于合并的内容

```

1.编辑文件，删除特殊符号，把文件修改到满意为止后保存退出；2.使用`git add <filename>`命令将此文件添加暂存区；3.使用`git commit -m "fix merge"`命令提交冲突修复（执行冲突修复时不能添加具体的文件名）。

![image-20220827231307442](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031401225.png)

##### 4.7.7 删除分支

> 注意在删除分支时要退出该分支

1 先切换到别的分支: `git checkout master`

2 删除本地分支： `git branch -d hot_fix`

3 若是删除不了能够强制删除，`git branch -D hot_fix`

4 有必要的状况下，删除远程分支：`git push origin --delete hot_fix`

![image-20220827231520070](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031401273.png)

## 03 【远程库操作】

### 1.推送到远程库

#### 1.1 创建github仓库

[创建新仓库 (github.com)](https://github.com/new)

![image-20221006163144237](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031408913.png)

#### 1.2 创建远程库地址别名

`git remote -v` 查看当前所有远程地址别名

`git remote add [别名] [远程地址]`

![image-20221006163319039](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031408397.png)

#### 1.3 推送

`git push [别名] [分支名]`

![image-20221006163529176](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031408272.png)

![image-20221006163609629](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031408072.png)

### 2.加入团队并推送

#### 2.1 克隆项目到本地

`git clone 仓库地址`

![image-20221006164655915](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031409107.png)

**效果**

- 完整的把远程库下载到本地

- 创建 origin 远程地址别名

- 初始化本地库

#### 2.2 添加新成员加入团队

![image-20221006164837999](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031409048.png)

![image-20221006164827658](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031409645.png)

![image-20221006165016543](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031409818.png)

![image-20221006165030823](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031409224.png)

#### 2.3 推送更新到远程库

1.更改用户名

![image-20221006184421259](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031410717.png)

2.修改文件并提交到本地库

![image-20221006170100066](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031410893.png)

3.推送到远程库

![image-20221006184352833](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031410718.png)

![image-20221006184333691](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031410010.png)

![image-20221006184344102](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031410377.png)

### 3.远程库的 SSH 登录

在 Windows 10 系统中，`凭据管理器`为我们记录了 GitHub 的 Windows 凭据，再次从终端经过 GitHub 写数据时，可自动保持登录状态。但其他 OS 不一定有这样的功能，因此不便于频繁地提交版本。
为此，可以使用 SSH 登录的方式访问远程库。

> 不同于 SSH 登录，使用 HTTPS 的方式可以在多个 GitHub 帐号间管理仓库。

![image-20220827231735884](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031410809.png)

#### 3.1 在本地 Home 目录生成 GitHub 公/私钥

`cd ~`进入当前用户的根目录

`rm -rvf .ssh` 删除.ssh 目录

使用命令`ssh-keygen -t <KeyType> -C <Annotation|AccountEmailAddress>`在本地 Home 目录生成 GitHub 公/私钥。

`ssh-keygen -t rsa -C dselegent@qq.com`

> 这里其实是填写github用户名

![image-20220827232018116](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031411572.png)

#### 3.2 查看 .ssh 目录下的文件

`cd .ssh`

`cat id_rsa.pub`

![image-20220827232355616](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031411581.png)

将秘钥全部复制

#### 3.3 在 GitHub 配置该 SSH 公钥

登录 GitHub 账户后，进入Settings中的SSH and GPG keys项执行配置：

![image-20220827232156887](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031411431.png)

![image-20220827232550986](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031411999.png)

#### 3.4 更改在本地的远程库地址

使用`git remote set-url <Alias4RemoteRepositoryAddress> <RemoteRepositoryAddress>`命令，将远程库地址由 HTTPS 方式切换为 SSH 方式：

![image-20220827233228262](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031411803.png)

也可以直接添加一个新的别名`origin_ssh`

![image-20221006192328180](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031412187.png)

随后，即可使用 SSH 的方式免密读写 GitHub 的内容。

![image-20221006192705628](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031412692.png)

![image-20221006192719254](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031412835.png)

### 4.解决冲突

#### 4.1 冲突的产生

冲突的产生：本地仓库与线上不一致时未git pull就开始编写代码 并且在编写完代码后试图git push

![image-20221006193046462](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031412967.png)

#### 4.2 解决冲突

- 要点
  - 如果不是基于 GitHub 远程库的最新版所做的修改，不能推送，必须先拉取。
  - 拉取下来后如果进入冲突状态，则按照“分支冲突解决”操作解决即可。

1. 首先我要在两个本地库更改`test2.txt`中的内容

`dselegent`

![image-20221006194022775](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031412912.png)

`dselegent-gmail`

![image-20221006194132829](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031412264.png)

2. `dselegent`推送到远程库

![image-20221006194251330](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031413823.png)

![image-20221006194305353](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031413039.png)

![image-20221006194313397](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031413441.png)

3. `dselegent-gmail`推送到远程库

![image-20221006194350085](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031413236.png)

4. 在`dselegent-gmail`中使用`git pull origin master`拉取最新的内容

> pull=fetch+merge
>
> git fetch [远程库地址别名]
>
> git merge [远程库地址别名/远程分支名】
>
> git pull [远程库地址别名] [远程分支名]

![image-20221006194801202](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031413749.png)

![image-20221006194846829](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031413224.png)

![image-20221006195232425](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031413964.png)

5. `dselegent-gmail`推送到远程库

![image-20221006195309995](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031414515.png)

![image-20221006195326732](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031414758.png)

![image-20221006195334121](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031414322.png)

### 5.跨团队协作

> 这里先把`dselegent-gmail`退出团队用来做示例

1. 点击右上角`fork`

![image-20221006195537205](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031414929.png)

![image-20221006200645023](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031414825.png)

2. 克隆到本地

![image-20221006200507493](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031415255.png)

3. 修改文件推送到远程库

![image-20221006200627526](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031415708.png)

4. `Pull Request`

![image-20221006200928505](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031415889.png)

![image-20221006200916957](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031415599.png)

5. 在`dselegent`中接收

   ![image-20221006201438135](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031415727.png)

![image-20221006201507387](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031416637.png)

![image-20221006201542512](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031416968.png)

## 04 【忽略某些文件】

在push给远程仓库时需要忽略某些文件时，需要在本地仓库新建`.gitignore`的文件，注意在windows下无法直接创建该文件，只能通过`Git Bash`来`touch .gitignore `来生`gitignore`文件

然后在`.gitignore`中书写规则如下：

常见规则写法

```markdown
/mtk/ 过滤整个文件夹

\*.zip 过滤所有.zip文件

/mtk/do.java 过滤某个具体文件

!do.java 不过滤某个文件
```', 'https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg@master/blog/coverImage/4c75705f-cd6f-40f3-a555-b209303a8a5d.png', 2, 0, 0, '2026-03-03 14:25:30', '2026-03-03 16:55:49')
ON CONFLICT DO NOTHING;

INSERT INTO "articles" ("id", "user_id", "category_id", "title", "summary", "content", "cover_image", "view_count", "favorite_count", "comment_count", "created_at", "updated_at") VALUES
  (3, 1, 1, 'TypeScript基本介绍与使用', '本文从TypeScript基础语法、类型系统、接口、泛型到工程配置与实际开发应用，全面讲解TS核心概念与使用方法，帮助前端开发者快速掌握类型安全的JavaScript超语言。', '## 1.简介

### 1.1 TypeScript简介

- [TS 官方文档](https://link.juejin.cn/?target=https%3A%2F%2Fwww.typescriptlang.org%2F)

1. **`TypeScript` 简称：TS，是 JavaScript 的超集**，简单来说就是：JS 有的 TS 都有。
2. 它对JS进行了扩展，向JS中引入了类型的概念，并添加了许多新的特性。
3. TS代码需要通过编译器编译为JS，然后再交由JS解析器执行。
4. TS完全兼容JS，换言之，任何的JS代码都可以直接当成JS使用。
5. 相较于JS而言，TS拥有了静态类型，更加严格的语法，更强大的功能；TS可以在代码执行前就完成代码的检查，减小了运行时异常的出现的几率；TS代码可以编译为任意版本的JS代码，可有效解决不同JS运行环境的兼容问题；同样的功能，TS的代码量要大于JS，但由于TS的代码结构更加清晰，变量类型更加明确，在后期代码的维护中TS却远远胜于JS。

![image-20220805180538856](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031435942.png)

> TS和JS之间的关系其实就是Less/Sass和CSS之间的关系
> 就像Less/Sass是对CSS进行扩展一样, TS也是对JS进行扩展
> 就像Less/Sass最终会转换成CSS一样, 我们编写好的TS代码最终也会换成JS

### 1.2 为什么要有 typescript

- 背景：JS 的类型系统存在“先天缺陷”弱类型，JS 代码中绝大部分错误都是类型错误（Uncaught TypeError）
  - 开发的时候，定义的变量本应该就有类型
- 这些经常出现的错误，导致了在使用 JS 进行项目开发时，增加了找 Bug、改 Bug 的时间，严重影响开发效率
- 从编程语言的动静来区分，**TypeScript 属于静态类型的编程语言**，**JavaScript 属于动态类型的编程语言**
  - 静态类型：**编译**期做类型检查
  - 动态类型：**执行**期做类型检查
- 代码编译和代码执行的顺序：1 编译 2 执行
- 对于 JS 来说：需要等到代码真正去执行的时候才能发现错误（晚）
- 对于 TS 来说：在代码编译的时候（代码执行前）就可以发现错误（早）

并且，配合 VSCode 等开发工具，TS 可以提前到**在编写代码的同时就发现代码中的错误**，减少找 Bug、改 Bug 时间

对比：

- 使用 JS：
  1. 在 VSCode 里面写代码
  2. 在浏览器中运行代码 --> 运行时，才会发现错误【晚】
- 使用 TS：
  1. 在 VSCode 里面写代码 --> 写代码的同时，就会发现错误【早】
  2. 在浏览器中运行代码

> 简单来说就是因为JavaScript是弱类型, 很多错误只有在运行时才会被发现
> 而TypeScript提供了一套静态检测机制, 可以帮助我们在编译时就发现错误

### 1.3 TypeScript相比JS的优势

1. 更早（写代码的同时）发现错误，减少找Bug、改Bug时间，提升开发效率。
2. 程序中任何位置的代码都有提示，随时随地的安全感，增强了开发体验。
3. 强大的类型系统提升了代码的可维护性，使得重构代码更加容易。
4. 支持最新的ECMAScript语法，优先体验最新的语法，让你走在前端技术的最前沿。
5. TS类型判断机制，不需要再代码中的每个地方都演示标注类型，让你在享受优势的同时，尽量降低来了成本。

除此之外，Vue 3 源码使用 TS 重写、Angular 默认支持 TS、React 与 TS 完美配合，TypeScript 已成为大中型前端 项目的首选编程语言。

目前，前端最新的开发技术栈：

1. React： TS + Hooks
2. Vue： TS + Vue3

- 注意： Vue2 对 TS 的支持不好~

## 2.TypeScript初体验

### 2.1 TypeScript 开发环境搭建

问题：为什么要安装编译TS的工具包？

回答：Node.js/浏览器，只认识JS代码，不认识TS代码。需要将TS代码转化为JS代码，然后才能运行。

1. 下载Node.js
   - 64位：https://nodejs.org/dist/v14.15.1/node-v14.15.1-x64.msi
   - 32位：https://nodejs.org/dist/v14.15.1/node-v14.15.1-x86.msi
2. 安装Node.js
3. 使用pnpm全局安装typescript
   - 进入命令行
   - 输入：pnpm i -g typescript

> - typescript 包：用来编译 TS 代码的包，提供了 `tsc` 命令，实现了 TS -> JS 的转化
> - 验证是否安装成功：tsc –v(查看 typescript 的版本)

![image-20220805183234278](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031436298.png)

### 2.2 编译并运行TS代码

- 创建 hello.ts 文件（注意：**TS 文件的后缀名为 `.ts`**）

- 将 TS 编译为 JS：在终端中输入命令，`tsc hello.ts`（此时，在同级目录中会出现一个同名的 JS 文件）
- 执行 JS 代码：在终端中输入命令，`node hello.js`

1 创建 ts 文件 ===> 2 编译 TS ===> 3 执行 JS

- 说明：所有合法的 JS 代码都是 TS 代码，有 JS 基础只需要学习 TS 的类型即可
- 注意：由 TS 编译生成的 JS 文件，代码中就没有类型信息了

**真正在开发过程中，其实不需要自己手动的通过 tsc 把 ts 文件转成 js 文件，这些工作应该交给webpack或者vite来完成**

### 2.3 简化运行TS的步骤

问题描述：每次修改代码后，都要重复执行两个命令，才能运行TS代码，太繁琐。

简化方式：使用ts-node包，直接在Node.js中执行TS代码。

安装命令：`pnpm i -g ts-node`(ts-node包提供了ts-node命令)。

使用方式：`ts-node hello.ts`。(遇到错误了：在安装完ts-node之后执行这个使用命令会报错，原因是缺少安装东西，执行命令 `pnpm  install -g tslib @types/node`)

解释：ts-node命令在内部偷偷的将TS->JS，然后，再运行JS代码。

### 2.4 官方playground

官方也提供了一个在线开发 TypeScript 的云环境——[Playground](https://link.juejin.cn?target=https%3A%2F%2Fwww.typescriptlang.org%2Fzh%2Fplay)。

基于它，我们无须在本地安装环境，只需要一个浏览器即可随时学习和编写 TypeScript，同时还可以方便地选择 TypeScript 版本、配置 tsconfig，并对 TypeScript 实时静态类型检测、转译输出 JavaScript 和在线执行。

而且在体验上，它也一点儿不逊色于任何本地的 IDE，对于刚刚学习 TypeScript 的我们来说，算是一个不错的选择。

## 3.TypeScript常用类型

### 3.1 概述

TypeScript 是 JS 的超集，TS 提供了 JS 的所有功能，并且额外的增加了：**类型系统**

- 所有的 JS 代码都是 TS 代码
- **JS 有类型**（比如，number/string 等），但是 **JS 不会检查变量的类型是否发生变化**，而 TS 会检查

TypeScript 类型系统的主要优势：**可以显示标记出代码中的意外行为，从而降低了发生错误的可能性**

**示例代码**:

```typescript
let age = 18

let age: number = 18
```

- 说明：代码中的 `: number` 就是**类型注解**
- 作用：**为变量添加类型约束**。比如，上述代码中，约定变量 age 的类型为 number 类型
- 解释：**约定了什么类型，就只能给变量赋值该类型的值，否则，就会报错**
- 约定了类型之后，代码的提示就会非常的清晰
- 错误演示：

```typescript
// 错误代码：
// 错误原因：将 string 类型的值赋值给了 number 类型的变量，类型不一致
let age: number = ''18''
```

### 3.2 TypeScript常见类型

可以将 TS 中的常用基础类型细分为两类：

- JS 已有类型
  - 原始类型，简单类型（`string、boolean、number、object、bigint、symbol、null 和 undefined`）
  - 复杂数据类型（数组，对象，函数等）
- TS 新增类型
  - 联合类型
  - 自定义类型（类型别名）
  - 接口
  - 元组
  - 字面量类型
  - 枚举
  - void
  - any
  - …

### 3.3 原始类型

#### 3.3.1 JS的八种内置类型

- 原始类型：`string、boolean、number、bigint、object、symbol、null 和 undefined`

- 特点：简单，这些类型，完全按照 JS 中类型的名称来书写

- number

  - ```typescript
    let decimal: number = 6;
    let hex: number = 0xf00d;
    let binary: number = 0b1010;
    let octal: number = 0o744;
    let big: bigint = 100n;
    ```

- boolean

  - ```typescript
    let isDone: boolean = false;
    ```

- string

  - ```typescript
    let color: string = "blue";
    color = ''red'';

    let fullName: string = `Bob Bobbington`;
    let age: number = 37;
    let sentence: string = `Hello, my name is ${fullName}.

    I''ll be ${age + 1} years old next month.`;
    ```

- 其它

  - ```typescript
    let a: null = null
    let b: undefined = undefined
    let obj: object = {x: 1}
    let s: symbol = Symbol()
    ```

> 对象类型：object（包括，数组、对象、函数等对象）。
>
> 特点：对象类型，在TS中更加细化，每个具体的对象都有自己的类型语法。

#### 3.3.2注意点

**null和undefined**

默认情况下 `null` 和 `undefined` 是所有类型的子类型。 就是说你可以把 `null` 和 `undefined` 赋值给其他类型。

```typescript
// null和undefined赋值给string
let str:string = "666";
str = null
str= undefined

// null和undefined赋值给number
let num:number = 666;
num = null
num= undefined

// null和undefined赋值给object
let obj:object ={};
obj = null
obj= undefined

// null和undefined赋值给Symbol
let sym: symbol = Symbol("me");
sym = null
sym= undefined

// null和undefined赋值给boolean
let isDone: boolean = false;
isDone = null
isDone= undefined

// null和undefined赋值给bigint
let big: bigint =  100n;
big = null
big= undefined
```

如果你在tsconfig.json指定了`"strictNullChecks":true` ，`null` 和 `undefined` 只能赋值给 `void` 和它们各自的类型。

**number和bigint**

虽然`number`和`bigint`都表示数字，但是这两个类型不兼容。

```typescript
let big: bigint =  100n;
let num: number = 6;
big = num;
num = big;
```

会抛出一个类型不兼容的 `ts(2322)` 错误。

### 3.4 数组类型

数组类型的两种写法：(**推荐使用number[]写法**)

```typescript
let numbers: number[] = [1,2,3]
let string: Array<string> = ["a","b","c"]
```

定义联合类型数组

```typescript
let arr:(number | string)[];
// 表示定义了一个名称叫做arr的数组,
// 这个数组中将来既可以存储数值类型的数据, 也可以存储字符串类型的数据
arr3 = [1, ''b'', 2, ''c''];
```

定义指定对象成员的数组：

```typescript
// interface是接口,最后面会讲到
interface Arrobj{
    name:string,
    age:number
}
let arr3:Arrobj[]=[{name:''jimmy'',age:22}]
```

### 3.5 联合类型与交叉类型

#### 3.5.1 联合类型

联合类型表示取值可以为多种类型中的一种，使用 `|` 分隔每个类型。

需求：数组中既有 number 类型，又有 string 类型，这个数组的类型应该如何写?

```ts
let arr: (number | string)[] = [1, ''a'', 3, ''b'']
```

- 解释：`|`（竖线）在 TS 中叫做**联合类型**，即：由两个或多个其他类型组成的类型，表示可以是这些类型中的任意一种
- 注意：这是 TS 中联合类型的语法，只有一根竖线，不要与 JS 中的或（|| 或）混淆了

```jsx
  let timer: number | null = null
  timer = setInterval(() => {}, 1000)

  // 定义一个数组，数组中可以有数字或者字符串, 需要注意 | 的优先级
  let arr: (number | string)[] = [1, ''abc'', 2]
```

联合类型通常与 `null` 或 `undefined` 一起使用：

```js
const sayHello = (name: string | undefined) => {
  /* ... */
};
```

例如，这里 `name` 的类型是 `string | undefined` 意味着可以将 `string` 或 `undefined` 的值传递给`sayHello` 函数。

```js
sayHello("semlinker");
sayHello(undefined);
```

通过这个示例，你可以凭直觉知道类型 A 和类型 B 联合后的类型是同时接受 A 和 B 值的类型。此外，对于联合类型来说，你可能会遇到以下的用法：

```js
let num: 1 | 2 = 1;
type EventNames = ''click'' | ''scroll'' | ''mousemove'';
```

以上示例中的 `1`、`2` 或 `''click''` 被称为字面量类型，用来约束取值只能是某几个值中的一个。

#### 3.5.1 交叉类型

交叉类型是将多个类型合并为一个类型。 这让我们可以把现有的多种类型叠加到一起成为一种类型，它包含了所需的所有类型的特性，使用`&`定义交叉类型。

```ts
{
  type Useless = string & number;
}
```

很显然，如果我们仅仅把原始类型、字面量类型、函数类型等原子类型合并成交叉类型，是没有任何用处的，因为任何类型都不能满足同时属于多种原子类型，比如既是 string 类型又是 number 类型。因此，在上述的代码中，类型别名 Useless 的类型就是个 never。

交叉类型真正的用武之地就是将多个接口类型合并成一个类型，从而实现等同接口继承的效果，也就是所谓的合并接口类型，如下代码所示：

```ts
  type IntersectionType = { id: number; name: string; } & { age: number };
  const mixed: IntersectionType = {
    id: 1,
    name: ''name'',
    age: 18
  }

```

在上述示例中，我们通过交叉类型，使得 IntersectionType 同时拥有了 id、name、age 所有属性，这里我们可以试着将合并接口类型理解为求并集。

### 3.6 类型别名

- `类型别名（自定义类型）`：类型别名用来给一个类型起个新名字。(类型别名常用于联合类型。)
- 使用场景：当同一类型（复杂）被多次使用时，可以通过类型别名，**简化该类型的使用**

```ts
type CustomArray = (number | string)[]

let arr1: CustomArray = [1, ''a'', 3, ''b'']
let arr2: CustomArray = [''x'', ''y'', 6, 7]


type Message = string | string[];
let greet = (message: Message) => {
  // ...
};
```

- 解释:
  1. 使用 `type` 关键字来创建自定义类型
  2. 类型别名（比如，此处的 _CustomArray_）可以是任意合法的变量名称
  3. 推荐使用大写字母开头
  4. 创建类型别名后，直接使用该类型别名作为变量的类型注解即可

> **注意：类型别名，诚如其名，即我们仅仅是给类型取了一个新的名字，并不是创建了一个新的类型。**

### 3.7 函数类型

#### 3.7.1 基本使用

- 函数的类型实际上指的是：`函数参数`和`返回值`的类型
- 为函数指定类型的两种方式：
  1. 单独指定参数、返回值的类型
  2. 同时指定参数、返回值的类型

1. 单独指定参数、返回值的类型：

```ts
// 函数声明
function add(a: number, b: number): number {
  return a + b
}

// 函数表达式
let mySum: (x: number, y: number) => number = function (x, y) {
    return x + y;
};

// 箭头函数
const add = (a: number, b: number): number => {
  return a + b
}
```

2. 同时指定参数、返回值的类型:

```ts
type AddFn = (a: number, b: number) => number

const add: AddFn = (a, b) => {
  return a + b
}
```

- 解释：当函数作为表达式时，可以通过类似箭头函数形式的语法来为函数添加类型
- 注意：这种形式只适用于函数表达式

3. 用接口定义函数类型

```typescript
interface ISearchFunc{
  (source: string, subString: string): boolean;
}
```

采用函数表达式接口定义函数的方式时，对等号左侧进行类型限制，可以保证以后对函数名赋值时保证参数个数、参数类型、返回值类型不变。

#### 3.7.2 void 类型

- `void`表示没有任何类型，和其他类型是平等关系，不能直接赋值:

  ```typescript
  let a: void;
  let b: number = a; // Error
  ```

  你只能为它赋予`null`和`undefined`（在`strictNullChecks`未指定为true时）。声明一个`void`类型的变量没有什么大用，我们一般也只有在函数没有返回值时去声明。

- 如果函数没有返回值，那么，函数返回值类型为：`void`

```ts
function greet(name: string): void {
  console.log(''Hello'', name)
}
```

- 值得注意的是，方法没有返回值将得到`undefined`，但是我们需要定义成`void`类型，而不是`undefined`类型。否则将报错:

```ts
// 如果什么都不写，此时，add 函数的返回值类型为： void
const add = () => {}
// 这种写法是明确指定函数返回值类型为 void，与上面不指定返回值类型相同
const add = (): void => {}

function fun(): undefined {
  console.log("this is TypeScript");
};
fun(); // Error

// 但，如果指定 返回值类型为 undefined，此时，函数体中必须显示的 return undefined 才可以
const add = (): undefined => {
  // 此处，返回的 undefined 是 JS 中的一个值
  return undefined
}
```

#### 3.7.3 never 类型

- void 用来表示空，以函数为例，就表示没有返回值的函数
- never 类型表示的是那些永不存在的值的类型。

值会永不存在的两种情况：

1. 如果一个函数执行时抛出了**异常**，那么这个函数永远不存在返回值（因为抛出异常会直接中断程序运行，这使得程序运行不到返回值那一步，即具有不可达的终点，也就永不存在返回了）；
2. 函数中执行无限循环的代码（**死循环**），使得程序永远无法运行到函数返回值那一步，永不存在返回。

```typescript
// 异常
function err(msg: string): never { // OK
  throw new Error(msg);
}

// 死循环
function loopForever(): never { // OK
  while (true) {};
}
```

`never`类型同`null`和`undefined`一样，也是任何类型的子类型，也可以赋值给任何类型。

但是没有类型是`never`的子类型或可以赋值给`never`类型（除了`never`本身之外），即使`any`也不可以赋值给`never`

```typescript
let ne: never;
let nev: never;
let an: any;

ne = 123; // Error
ne = nev; // OK
ne = an; // Error
ne = (() => { throw new Error("异常"); })(); // OK
ne = (() => { while(true) {} })(); // OK
```

在 TypeScript 中，可以利用 never 类型的特性来实现全面性检查，具体示例如下：

```typescript
type Foo = string | number;

function controlFlowAnalysisWithNever(foo: Foo) {
  if (typeof foo === "string") {
    // 这里 foo 被收窄为 string 类型
  } else if (typeof foo === "number") {
    // 这里 foo 被收窄为 number 类型
  } else {
    // foo 在这里是 never
    const check: never = foo;
  }
}
```

注意在 else 分支里面，我们把收窄为 never 的 foo 赋值给一个显示声明的 never 变量。如果一切逻辑正确，那么这里应该能够编译通过。但是假如后来有一天你的同事修改了 Foo 的类型：

```typescript
type Foo = string | number | boolean;
```

然而他忘记同时修改 `controlFlowAnalysisWithNever` 方法中的控制流程，这时候 else 分支的 foo 类型会被收窄为 `boolean` 类型，导致无法赋值给 never 类型，这时就会产生一个编译错误。通过这个方式，我们可以确保`controlFlowAnalysisWithNever` 方法总是穷尽了 Foo 的所有可能类型。 通过这个示例，我们可以得出一个结论：**使用 never 避免出现新增了联合类型没有对应的实现，目的就是写出类型绝对安全的代码。**

比较:`void`和`never`

```typescript
// void 用来表示空，以函数为例，就表示没有返回值的函数
function fn(): void {
  console.log(''hello'');
  return undefined;
  return;
}

// never 表示永远不会返回结果
function fn1(): never {
  throw new Error(''出错啦！'');
}
```

#### 3.7.4 可选参数

- 使用函数实现某个功能时，参数可以传也可以不传。这种情况下，在给函数参数指定类型时，就用到**可选参数**了
- 比如，数组的 slice 方法，可以 `slice()` 也可以 `slice(1)` 还可以 `slice(1, 3)`

```ts
function buildName(firstName: string, lastName?: string) {
    if (lastName) {
        return firstName + '' '' + lastName;
    } else {
        return firstName;
    }
}
let tomcat = buildName(''Tom'', ''Cat'');
let tom = buildName(''Tom'');
```

- 可选参数：在可传可不传的参数名称后面添加 `?`（问号）
- 注意：**可选参数只能出现在参数列表的最后**，也就是说可选参数后面不能再出现必选参数

#### 3.7.5 参数默认值

```typescript
function buildName(firstName: string, lastName = ''Cat'') {
    return firstName + '' '' + lastName;
}
let tomcat = buildName(''Tom'', ''Cat'');
let tom = buildName(''Tom'');
```

> 默认值会自动判断类型

#### 3.7.6 剩余参数

```typescript
function push(array: any[], ...items: any[]) {
    items.forEach(function(item) {
        array.push(item);
    });
}
let a = [];
push(a, 1, 2, 3);
```

#### 3.7.7 函数重载

由于 JavaScript 是一个动态语言，我们通常会使用不同类型的参数来调用同一个函数，该函数会根据不同的参数而返回不同的类型的调用结果：

```js
function add(x, y) {
 return x + y;
}
add(1, 2); // 3
add("1", "2"); //"12"
```

由于 TypeScript 是 JavaScript 的超集，因此以上的代码可以直接在 TypeScript 中使用，但当 TypeScript 编译器开启 `noImplicitAny` 的配置项时，以上代码会提示以下错误信息：

```js
Parameter ''x'' implicitly has an ''any'' type.
Parameter ''y'' implicitly has an ''any'' type.
```

该信息告诉我们参数 x 和参数 y 隐式具有 `any` 类型。为了解决这个问题，我们可以为参数设置一个类型。因为我们希望 `add` 函数同时支持 string 和 number 类型，因此我们可以定义一个 `string | number` 联合类型，同时我们为该联合类型取个别名：

```ts
type Combinable = string | number;
```

在定义完 Combinable 联合类型后，我们来更新一下 `add` 函数：

```ts
function add(a: Combinable, b: Combinable) {
    if (typeof a === ''string'' || typeof b === ''string'') {
     return a.toString() + b.toString();
    }
    return a + b;
}
```

为 `add` 函数的参数显式设置类型之后，之前错误的提示消息就消失了。那么此时的 `add` 函数就完美了么，我们来实际测试一下：

```ts
const result = add(''Semlinker'', '' Kakuqo'');
result.split('' '');
```

在上面代码中，我们分别使用 `''Semlinker''` 和 `'' Kakuqo''` 这两个字符串作为参数调用 add 函数，并把调用结果保存到一个名为 `result` 的变量上，这时候我们想当然的认为此时 result 的变量的类型为 string，所以我们就可以正常调用字符串对象上的 `split` 方法。但这时 TypeScript 编译器又出现以下错误信息了：

```ts
Property ''split'' does not exist on type ''number''.
```

很明显 `number` 类型的对象上并不存在 `split` 属性。问题又来了，那如何解决呢？这时我们就可以利用 TypeScript 提供的函数重载特性。

> **函数重载或方法重载是使用相同名称和不同参数数量或类型创建多个方法的一种能力。** 要解决前面遇到的问题，方法就是为同一个函数提供多个函数类型定义来进行函数重载，编译器会根据这个列表去处理函数的调用。

```ts
type Types = number | string
function add(a:number,b:number):number;
function add(a: string, b: string): string;
function add(a: string, b: number): string;
function add(a: number, b: string): string;
function add(a:Types, b:Types) {
  if (typeof a === ''string'' || typeof b === ''string'') {
    return a.toString() + b.toString();
  }
  return a + b;
}
const result = add(''Semlinker'', '' Kakuqo'');
result.split('' '');
```

在以上代码中，我们为 add 函数提供了多个函数类型定义，从而实现函数的重载。之后，可恶的错误消息又消失了，因为这时 result 变量的类型是 `string` 类型。

### 3.8 类型推断

```typescript
{
  let str: string = ''this is string'';
  let num: number = 1;
  let bool: boolean = true;
}
{
  const str: string = ''this is string'';
  const num: number = 1;
  const bool: boolean = true;
}
```

看着上面的示例，可能你已经在嘀咕了：定义基础类型的变量都需要写明类型注解，TypeScript 太麻烦了吧？在示例中，使用 let 定义变量时，我们写明类型注解也就罢了，毕竟值可能会被改变。可是，使用 `const` 常量时还需要写明类型注解，那可真的很麻烦。

实际上，TypeScript 早就考虑到了这么简单而明显的问题。

- 在很多情况下, TS 某些没有明确指出类型的地方，**TS 的类型推断机制会帮助提供类型**
- 换句话说：由于类型推断的存在，这些地方，类型注解可以省略不写
- 发生类型推断的 2 种常见场景:
  1. 具有初始化值的变量
  2. 有默认值的函数参数、函数返回的类型都可以根据上下文推断出来。

```ts
{
  let str = ''this is string''; // 等价
  let num = 1; // 等价
  let bool = true; // 等价
}
{
  const str = ''this is string''; // 不等价
  const num = 1; // 不等价
  const bool = true; // 不等价
}

```

我们能根据 return 语句推断函数返回的类型，如下代码所示：

```typescript
{
  /** 根据参数的类型，推断出返回值的类型也是 number */
  function add1(a: number, b: number) {
    return a + b;
  }
  const x1= add1(1, 1); // 推断出 x1 的类型也是 number

  /** 推断参数 b 的类型是数字或者 undefined，返回值的类型也是数字 */
  function add2(a: number, b = 1) {
    return a + b;
  }
  const x2 = add2(1);
  const x3 = add2(1, ''1''); // ts(2345) Argument of type "1" is not assignable to parameter of type ''number | undefined
}
```

我们把 TypeScript 这种基于赋值表达式推断类型的能力称之为`类型推断`。

> 如果定义的时候没有赋值，不管之后有没有赋值，都会被推断成 `any` 类型而完全不被类型检查：
>
> ```typescript
> let myFavoriteNumber;
> myFavoriteNumber = ''seven'';
> myFavoriteNumber = 7;
> ```

- 推荐：**能省略类型注解的地方就省略**（~~偷懒~~，充分利用TS类型推断的能力，提升开发效率）
- 技巧：如果不知道类型，可以通过鼠标悬停在变量名称上，利用 VSCode 的提示来查看类型

### 3.9 对象类型

#### 3.9.1 基本使用

- JS 中的对象是由属性和方法构成的，而 **TS 对象的类型就是在描述对象的结构**（有什么类型的属性和方法）
- 对象类型的写法:

```ts
// 空对象
let person: {} = {}

// 有属性的对象
let person: { name: string } = {
  name: ''同学''
}

// 既有属性又有方法的对象
// 在一行代码中指定对象的多个属性类型时，使用 `;`（分号）来分隔
let person: { name: string; sayHi(): void } = {
  name: ''jack'',
  sayHi() {}
}

// 对象中如果有多个类型，可以换行写：
// 通过换行来分隔多个属性类型，可以去掉 `;`
let person: {
  name: string
  sayHi(): void
} = {
  name: ''jack'',
  sayHi() {}
}
```

- 解释:
  1. 使用 `{}` 来描述对象结构
  2. 属性采用`属性名: 类型`的形式
  3. 方法采用`方法名(): 返回值类型`的形式

#### 3.9.2 箭头函数形式的方法类型

- 方法的类型也可以使用箭头函数形式

```ts
{
    greet(name: string):string
    greet: (name: string) => string
}



type Person = {
  greet: (name: string) => void;
  greet(name: string):void;
}

let person: Person = {
  greet(name) {
    console.log(name)
  }
}
```

#### 3.9.3 对象可选属性

- 对象的属性或方法，也可以是可选的，此时就用到**可选属性**了
- 比如，我们在使用 `axios({ ... })` 时，如果发送 GET 请求，method 属性就可以省略
- 可选属性的语法与函数可选参数的语法一致，都使用 `?` 来表示

```ts
type Config = {
  url: string
  method?: string
}

function axios(config: Config) {
  console.log(config)
}

```

#### 3.9.4 使用类型别名

- 注意：直接使用 `{}` 形式为对象添加类型，会降低代码的可读性（不好辨识类型和值）
- 推荐：**使用类型别名为对象添加类型**

```ts
// 创建类型别名
type Person = {
  name: string
  sayHi(): void
}

// 使用类型别名作为对象的类型：
let person: Person = {
  name: ''jack'',
  sayHi() {}
}
```

#### 3.9.5 任意属性

有时候我们希望一个对象中除了包含必选和可选属性之外，还允许有其他的任意属性，这时我们可以使用 **索引签名** 的形式来满足上述要求。

```js
// [propName: string]: any 表示任意类型的属性
let c: {name: string, [propName: string]: any};
c = {name: ''猪八戒'', age: 18, gender: ''男''};
```

需要注意的是，**一旦定义了任意属性，那么确定属性和可选属性的类型都必须是它的类型的子集**

### 3.10 元组类型

#### 3.10.1 元祖定义

众所周知，数组一般由同种类型的值组成，但有时我们需要在单个变量中存储不同类型的值，这时候我们就可以使用元组。在 JavaScript 中是没有元组的，元组是 TypeScript 中特有的类型，其工作方式类似于数组。

元组最重要的特性是可以限制`数组元素的个数和类型`，它特别适合用来实现多值返回。

- 场景：在地图中，使用经纬度坐标来标记位置信息
- 可以使用数组来记录坐标，那么，该数组中只有两个元素，并且这两个元素都是数值类型

```ts
let position: number[] = [116.2317, 39.5427]
```

- 使用 number[] 的缺点：不严谨，因为该类型的数组中可以出现任意多个数字
- 更好的方式：`元组 Tuple`
- 元组类型是另一种类型的数组，它确切地知道包含多少个元素，**以及特定索引对应的类型**（元祖用于保存定长定数据类型的数据）

```ts
// 类型必须匹配且个数必须为2
let position: [number, number] = [39.5427, 116.2317]
```

- 解释：
  1. 元组类型可以确切地标记出有多少个元素，以及每个元素的类型
  2. 该示例中，元素有两个元素，每个元素的类型都是 number

**注意**，元组类型只能表示一个已知元素数量和类型的数组，长度已指定，越界访问会提示错误。如果一个数组中可能有多种类型，数量和类型都不确定，那就直接`any[]`

#### 3.10.2 元祖类型的解构赋值

我们可以通过下标的方式来访问元组中的元素，当元组中的元素较多时，这种方式并不是那么便捷。其实元组也是支持解构赋值的：

```typescript
let employee: [number, string] = [1, "Semlinker"];
let [id, username] = employee;
console.log(`id: ${id}`);
console.log(`username: ${username}`);
```

以上代码成功运行后，控制台会输出以下消息：

```typescript
id: 1
username: Semlinker
```

这里需要注意的是，在解构赋值时，解构数组元素的个数是不能超过元组中元素的个数，否则也会出现错误，比如：

```typescript
let employee: [number, string] = [1, "Semlinker"];
let [id, username, age] = employee;
```

在以上代码中，我们新增了一个 age 变量，但此时 TypeScript 编译器会提示以下错误信息：

```typescript
Tuple type ''[number, string]'' of length ''2'' has no element at index ''2''.
```

很明显元组类型 `[number, string]` 的长度是 `2`，在位置索引 `2` 处不存在任何元素。

#### 3.10.3 元组类型的可选元素

与函数签名类型，在定义元组类型时，我们也可以通过 `?` 号来声明元组类型的可选元素，具体的示例如下：

```typescript
let optionalTuple: [string, boolean?];
optionalTuple = ["Semlinker", true];
console.log(`optionalTuple : ${optionalTuple}`);
optionalTuple = ["Kakuqo"];
console.log(`optionalTuple : ${optionalTuple}`);
```

在上面代码中，我们定义了一个名为 `optionalTuple` 的变量，该变量的类型要求包含一个必须的字符串属性和一个可选布尔属性，该代码正常运行后，控制台会输出以下内容：

```js
optionalTuple : Semlinker,true
optionalTuple : Kakuqo
```

那么在实际工作中，声明可选的元组元素有什么作用？这里我们来举一个例子，在三维坐标轴中，一个坐标点可以使用 `(x, y, z)` 的形式来表示，对于二维坐标轴来说，坐标点可以使用 `(x, y)` 的形式来表示，而对于一维坐标轴来说，只要使用 `(x)` 的形式来表示即可。针对这种情形，在 TypeScript 中就可以利用元组类型可选元素的特性来定义一个元组类型的坐标点，具体实现如下：

```typescript
type Point = [number, number?, number?];

const x: Point = [10]; // 一维坐标点
const xy: Point = [10, 20]; // 二维坐标点
const xyz: Point = [10, 20, 10]; // 三维坐标点

console.log(x.length); // 1
console.log(xy.length); // 2
console.log(xyz.length); // 3
```

#### 3.10.4 元组类型的剩余元素

元组类型里最后一个元素可以是剩余元素，形式为 `...X`，这里 `X` 是数组类型。**剩余元素代表元组类型是开放的，可以有零个或多个额外的元素。** 例如，`[number, ...string[]]` 表示带有一个 `number` 元素和任意数量`string` 类型元素的元组类型。为了能更好的理解，我们来举个具体的例子：

```js
type RestTupleType = [number, ...string[]];
let restTuple: RestTupleType = [666, "Semlinker", "Kakuqo", "Lolo"];
console.log(restTuple[0]);
console.log(restTuple[1]);
```

#### 3.10.5 只读的元组类型

TypeScript 3.4 还引入了对只读元组的新支持。我们可以为任何元组类型加上 `readonly` 关键字前缀，以使其成为只读元组。具体的示例如下：

```js
const point: readonly [number, number] = [10, 20];
```

在使用 `readonly` 关键字修饰元组类型之后，任何企图修改元组中元素的操作都会抛出异常：

```js
// Cannot assign to ''0'' because it is a read-only property.
point[0] = 1;
// Property ''push'' does not exist on type ''readonly [number, number]''.
point.push(0);
// Property ''pop'' does not exist on type ''readonly [number, number]''.
point.pop();
// Property ''splice'' does not exist on type ''readonly [number, number]''.
point.splice(1, 1);
```

### 3.11 字面量类型

在 TypeScript 中，字面量不仅可以表示值，还可以表示类型，即所谓的字面量类型。

#### 3.11.1 基本使用

- 思考以下代码，两个变量的类型分别是什么?

```ts
let str1 = ''Hello TS''
const str2 = ''Hello TS''
```

- 通过 TS 类型推断机制，可以得到答案：
  1. 变量 str1 的类型为：string
  2. 变量 str2 的类型为：''Hello TS''
- 解释:

1. str1 是一个变量(let)，它的值可以是任意字符串，所以类型为:string
2. str2 是一个常量(const)，它的值不能变化只能是 ''Hello TS''，所以，它的类型为:''Hello TS''

- 注意：此处的 ''Hello TS''，就是一个**字面量类型**，也就是说某个特定的字符串也可以作为 TS 中的类型

目前，TypeScript 支持 3 种字面量类型：字符串字面量类型、数字字面量类型、布尔字面量类型，对应的字符串字面量、数字字面量、布尔字面量分别拥有与其值一样的字面量类型，具体示例如下：

```typescript
{
  let specifiedStr: ''this is string'' = ''this is string'';
  let specifiedNum: 1 = 1;
  let specifiedBoolean: true = true;
}
```

比如 ''this is string'' （这里表示一个字符串字面量类型）类型是 string 类型（确切地说是 string 类型的子类型），而 string 类型不一定是 ''this is string''（这里表示一个字符串字面量类型）类型，如下具体示例：

```typescript
{
  let specifiedStr: ''this is string'' = ''this is string'';
  let str: string = ''any string'';
  specifiedStr = str; // ts(2322) 类型 ''"string"'' 不能赋值给类型 ''this is string''
  str = specifiedStr; // ok
}
```

''this is string'' 字面量类型可以给 string 类型赋值，但是 string 类型不能给 ''this is string'' 字面量类型赋值。

#### 3.11.2 字符串字面量类型

一般来说，我们可以使用一个字符串字面量类型作为变量的类型，如下代码所示：

```js
let hello: ''hello'' = ''hello'';
hello = ''hi''; // ts(2322) Type ''"hi"'' is not assignable to type ''"hello"''
```

实际上，定义单个的字面量类型并没有太大的用处，它真正的应用场景是可以把多个字面量类型组合成一个联合类型（后面会讲解），用来描述拥有明确成员的实用的集合。

如下代码所示，我们使用字面量联合类型描述了一个明确、可 ''up'' 可 ''down'' 的集合，这样就能清楚地知道需要的数据结构了。

```js
type Direction = ''up'' | ''down'';

function move(dir: Direction) {
  // ...
}
move(''up''); // ok
move(''right''); // ts(2345) Argument of type ''"right"'' is not assignable to parameter of type ''Direction''
```

通过使用字面量类型组合的联合类型，我们可以限制函数的参数为指定的字面量类型集合，然后编译器会检查参数是否是指定的字面量类型集合里的成员。

因此，相较于使用 string 类型，使用字面量类型（组合的联合类型）可以将函数的参数限定为更具体的类型。这不仅提升了程序的可读性，还保证了函数的参数类型，可谓一举两得。

#### 3.11.3 数字字面量类型及布尔字面量类型

数字字面量类型和布尔字面量类型的使用与字符串字面量类型的使用类似，我们可以使用字面量组合的联合类型将函数的参数限定为更具体的类型，比如声明如下所示的一个类型 Config：

```ts
interface Config {
    size: ''small'' | ''big'';
    isEnable:  true | false;
    margin: 0 | 2 | 4;
}
```

在上述代码中，我们限定了 size 属性为字符串字面量类型 ''small'' | ''big''，isEnable 属性为布尔字面量类型 true | false（布尔字面量只包含 true 和 false，true | false 的组合跟直接使用 boolean 没有区别），margin 属性为数字字面量类型 0 | 2 | 4。

#### 3.11.4 let和const分析

我们先来看一个 const 示例，如下代码所示：

```js
{
  const str = ''this is string''; // str: ''this is string''
  const num = 1; // num: 1
  const bool = true; // bool: true
}
```

在上述代码中，我们将 const 定义为一个不可变更的常量，在缺省类型注解的情况下，TypeScript 推断出它的类型直接由赋值字面量的类型决定，这也是一种比较合理的设计。

接下来我们看看如下所示的 let 示例:

```js
{

  let str = ''this is string''; // str: string
  let num = 1; // num: number
  let bool = true; // bool: boolean
}
```

在上述代码中，缺省显式类型注解的可变更的变量的类型转换为了赋值字面量类型的父类型，比如 str 的类型是 ''this is string'' 类型（这里表示一个字符串字面量类型）的父类型 string，num 的类型是 1 类型的父类型 number。

这种设计符合编程预期，意味着我们可以分别赋予 str 和 num 任意值（只要类型是 string 和 number 的子集的变量）：

```js
  str = ''any string'';
  num = 2;
  bool = false;
```

我们将 TypeScript 的字面量子类型转换为父类型的这种设计称之为 "literal widening"，也就是字面量类型的拓宽，比如上面示例中提到的字符串字面量类型转换成 string 类型，下面我们着重介绍一下。

#### 3.11.5 使用模式和场景

- 使用模式：**字面量类型配合联合类型一起使用**
- 使用场景：用来表示一组明确的可选值列表
- 比如，在贪吃蛇游戏中，游戏的方向的可选值只能是上、下、左、右中的任意一个

```ts
// 使用自定义类型:
type Direction = ''up'' | ''down'' | ''left'' | ''right''

function changeDirection(direction: Direction) {
  console.log(direction)
}

// 调用函数时，会有类型提示：
changeDirection(''up'')
```

- 解释：参数 direction 的值只能是 up/down/left/right 中的任意一个
- 优势：相比于 string 类型，使用字面量类型更加精确、严谨

#### 3.11.6 类型拓宽(Type Widening)

所有通过 let 或 var 定义的变量、函数的形参、对象的非只读属性，如果满足指定了初始值且未显式添加类型注解的条件，那么它们推断出来的类型就是指定的初始值字面量类型拓宽后的类型，这就是字面量类型拓宽。

下面我们通过字符串字面量的示例来理解一下字面量类型拓宽：

```js
  let str = ''this is string''; // 类型是 string
  let strFun = (str = ''this is string'') => str; // 类型是 (str?: string) => string;
  const specifiedStr = ''this is string''; // 类型是 ''this is string''
  let str2 = specifiedStr; // 类型是 ''string''
  let strFun2 = (str = specifiedStr) => str; // 类型是 (str?: string) => string;
```

因为第 1~2 行满足了 let、形参且未显式声明类型注解的条件，所以变量、形参的类型拓宽为 string（形参类型确切地讲是 string | undefined）。

因为第 3 行的常量不可变更，类型没有拓宽，所以 specifiedStr 的类型是 ''this is string'' 字面量类型。

第 4~5 行，因为赋予的值 specifiedStr 的类型是字面量类型，且没有显式类型注解，所以变量、形参的类型也被拓宽了。其实，这样的设计符合实际编程诉求。我们设想一下，如果 str2 的类型被推断为 ''this is string''，它将不可变更，因为赋予任何其他的字符串类型的值都会提示类型错误。

基于字面量类型拓宽的条件，我们可以通过如下所示代码添加显示类型注解控制类型拓宽行为。

```js
{
  const specifiedStr: ''this is string'' = ''this is string''; // 类型是 ''"this is string"''
  let str2 = specifiedStr; // 即便使用 let 定义，类型是 ''this is string''
}
```

实际上，除了字面量类型拓宽之外，TypeScript 对某些特定类型值也有类似 "Type Widening" （类型拓宽）的设计，下面我们具体来了解一下。

比如对 null 和 undefined 的类型进行拓宽，通过 let、var 定义的变量如果满足未显式声明类型注解且被赋予了 null 或 undefined 值，则推断出这些变量的类型是 any：

```js
{
  let x = null; // 类型拓宽成 any
  let y = undefined; // 类型拓宽成 any

  /** -----分界线------- */
  const z = null; // 类型是 null

  /** -----分界线------- */
  let anyFun = (param = null) => param; // 形参类型是 null
  let z2 = z; // 类型是 null
  let x2 = x; // 类型是 null
  let y2 = y; // 类型是 undefined
}
```

**注意：在严格模式下，一些比较老的版本中（2.0）null 和 undefined 并不会被拓宽成“any”。**

#### 3.11.7 类型缩小(Type Narrowing)

在 TypeScript 中，我们可以通过某些操作将变量的类型由一个较为宽泛的集合缩小到相对较小、较明确的集合，这就是 "Type Narrowing"。

比如，我们可以使用类型守卫将函数参数的类型从 any 缩小到明确的类型，具体示例如下：

```js
{
  let func = (anything: any) => {
    if (typeof anything === ''string'') {
      return anything; // 类型是 string
    } else if (typeof anything === ''number'') {
      return anything; // 类型是 number
    }
    return null;
  };
}
```

在 VS Code 中 hover 到第 4 行的 anything 变量提示类型是 string，到第 6 行则提示类型是 number。

同样，我们可以使用类型守卫将联合类型缩小到明确的子类型，具体示例如下：

```js
{
  let func = (anything: string | number) => {
    if (typeof anything === ''string'') {
      return anything; // 类型是 string
    } else {
      return anything; // 类型是 number
    }
  };
}
```

当然，我们也可以通过字面量类型等值判断（===）或其他控制流语句（包括但不限于 if、三目运算符、switch 分支）将联合类型收敛为更具体的类型，如下代码所示：

```js
{
  type Goods = ''pen'' | ''pencil'' |''ruler'';
  const getPenCost = (item: ''pen'') => 2;
  const getPencilCost = (item: ''pencil'') => 4;
  const getRulerCost = (item: ''ruler'') => 6;
  const getCost = (item: Goods) =>  {
    if (item === ''pen'') {
      return getPenCost(item); // item => ''pen''
    } else if (item === ''pencil'') {
      return getPencilCost(item); // item => ''pencil''
    } else {
      return getRulerCost(item); // item => ''ruler''
    }
  }
}
```

在上述 getCost 函数中，接受的参数类型是字面量类型的联合类型，函数内包含了 `if` 语句的 3 个流程分支，其中每个流程分支调用的函数的参数都是具体独立的字面量类型。

那为什么类型由多个字面量组成的变量 item 可以传值给仅接收单一特定字面量类型的函数 `getPenCost、getPencilCost、getRulerCost` 呢？这是因为在每个流程分支中，编译器知道流程分支中的 item 类型是什么。比如 item === ''pencil'' 的分支，item 的类型就被收缩为“pencil”。

事实上，如果我们将上面的示例去掉中间的流程分支，编译器也可以推断出收敛后的类型，如下代码所示：

```js
  const getCost = (item: Goods) =>  {
    if (item === ''pen'') {
      item; // item => ''pen''
    } else {
      item; // => ''pencil'' | ''ruler''
    }
  }
```

### 3.12 枚举类型

#### 3.12.1 基本使用

- 枚举的功能类似于**字面量类型+联合类型组合**的功能，也可以表示一组明确的可选值
- 枚举：定义一组命名常量。它描述一个值，该值可以是这些命名常量中的一个

```ts
// 创建枚举
enum 枚举名 {
    枚举项 = 枚举值,
    枚举项 = 枚举值,
}
```

- 解释:
  1. 使用 `enum` 关键字定义枚举
  2. 约定枚举名称以大写字母开头
  3. 枚举中的多个值之间通过 `,`（逗号）分隔
  4. 定义好枚举后，直接使用枚举名称作为类型注解

#### 3.12.2 数字枚举

- 问题：我们把枚举成员作为了函数的实参，它的值是什么呢?
- 解释：通过将鼠标移入 Gender.Boy，可以看到枚举成员 Boy 的值为 1
- 注意：枚举成员是有值的，默认为：从 0 开始自增的数值
- 我们把，枚举成员的值为数字的枚举，称为：`数字枚举`
- 当然，也可以给枚举中的成员初始化值

```ts
{
  /*
    ✅开发需求：
      用户编辑界面，用户选择的性别    男  女  未知
      后端接口参数要求传的是数字对应为 1   0  -1

    🎉开发经验：
      TS项目中可通过设计枚举结构，提高源代码的可读性
  */

  // 定义枚举结构
  // enum Gender {
  //   Boy = 1,
  //   Girl = 0,
  //   Unknown = -1
  // }

  // 🔔补充：枚举项会自动自增，默认从 0 开始
  enum Gender {
    Unknown = -1,
    Girl,
    Boy,
  }

  // 模拟后端所需的参数
  const query: Gender = {
    name: ''用户名'',
    // gender: Gender.Boy 等价于 gender: 1，🔔但代码可读性更高
    gender: Gender.Boy,
  }

  console.log(''query'', query)
```

#### 3.12.3 字符串枚举-了解即可

- 字符串枚举：枚举成员的值是字符串
- 注意：字符串枚举没有自增长行为，因此，**字符串枚举的每个成员必须有初始值**

```ts
enum Direction {
  Up = ''UP'',
  Down = ''DOWN'',
  Left = ''LEFT'',
  Right = ''RIGHT''
}
```

#### 3.12.4 枚举实现原理

- 枚举是 TS 为数不多的非 JavaScript 类型级扩展(不仅仅是类型)的特性之一
- 因为：其他类型仅仅被当做类型，而枚举不仅用作类型，还提供值(枚举成员都是有值的)
- 也就是说，其他的类型会在编译为 JS 代码时自动移除。但是，**枚举类型会被编译为 JS 代码**

```ts
enum Gender {
    Unknown = -1,
    Girl = 0,
    Boy = 1,
}

// 会被编译为以下 JS 代码：
var Gender;
(function (Gender) {
    Gender[Gender["Unknown"] = -1] = "Unknown";
    Gender[Gender["Girl"] = 0] = "Girl";
    Gender[Gender["Boy"] = 1] = "Boy";
})(Gender || (Gender = {}));
```

- 说明：枚举与前面讲到的字面量类型+联合类型组合的功能类似，都用来表示一组明确的可选值列表
- 一般情况下，**推荐使用字面量类型+联合类型组合的方式**，因为相比枚举，这种方式更加直观、简洁、高效

### 3.13 any 类型

在 TypeScript 中，任何类型都可以被归为 any 类型。这让 any 类型成为了类型系统的顶级类型.

- **原则:不推荐使用 any**!这会让 TypeScript 变为 “AnyScript”(失去 TS 类型保护的优势)
- 一个变量设置类型为any后相当于对该变量关闭了TS的类型检测
- 当值的类型为 any 时，可以对该值进行任意操作，并且不会有代码提示

```ts
let a: any = 666;
a = "Semlinker";
a = false;
a = 66
a = undefined
a = null
a = []
a = {}

let a: string = ''seven'';
a = 7;
// TS2322: Type ''number'' is not assignable to type ''string''.
```

- 解释:以上操作都不会有任何类型错误提示，即使可能存在错误

- 尽可能的避免使用 any 类型，除非临时使用 any 来“避免”书写很长、很复杂的类型

- 其他隐式具有 any 类型的情况

  1. 声明变量不提供类型也不提供默认值

     ```typescript
     let something;
     something = ''seven'';
     something = 7;
     something.setName(''Tom'');
     ```

     等价于

     ```typescript
     let something: any;
     something = ''seven'';
     something = 7;
     something.setName(''Tom'');
     ```

  2. 函数参数不加类型

- 注意：因为不推荐使用 any，所以，这两种情况下都应该提供类型

在许多场景下，这太宽松了。使用 `any` 类型，可以很容易地编写类型正确但在运行时有问题的代码。如果我们使用 `any` 类型，就无法使用 TypeScript 提供的大量的保护机制。请记住，`any 是魔鬼！`尽量不要用any。

为了解决 `any` 带来的问题，TypeScript 3.0 引入了 `unknown` 类型。

### 3.14 unknown 类型

#### 3.14.1 基本使用

`unknown`与`any`一样，所有类型都可以分配给`unknown`:

```typescript
// unknown 表示未知类型的值
let e: unknown;
e = 10;
e = ''hello'';
```

`unknown`与`any`的最大区别是： 任何类型的值可以赋值给`any`，同时`any`类型的值也可以赋值给任何类型。`unknown` 任何类型的值都可以赋值给它，但它只能赋值给`unknown`和`any`。看看下面这个例子:

```typescript
let notSure: unknown = 4;
let uncertain: any = notSure; // OK

let notSure: any = 4;
let uncertain: unknown = notSure; // OK

let notSure: unknown = 4;
let uncertain: number = notSure; // Error
```

> unknown 实际上就是一个类型安全的any
>
> unknown类型的变量，不能直接赋值给其他变量（除了自己和any）

如果不缩小类型，就无法对`unknown`类型执行任何操作：

```typescript
function getDog() {
 return ''123''
}

const dog: unknown = {hello: getDog};
dog.hello(); // Error
```

这种机制起到了很强的预防性，更安全，这就要求我们必须缩小类型，我们可以使用`typeof`、`类型断言`等方式来缩小未知范围：

```typescript
function getDogName() {
 let x: unknown;
 return x;
};
const dogName = getDogName();
// 直接使用
const upName = dogName.toLowerCase(); // Error
// typeof
if (typeof dogName === ''string'') {
  const upName = dogName.toLowerCase(); // OK
}
```

但是这样才能赋值太麻烦了，所以引出了类型断言。

#### 3.14.2 类型断言

有些情况下，变量的类型对于我们来说是很明确，但是TS编译器却并不清楚，此时，可以通过类型断言来告诉编译器变量的类型。

类型断言好比其他语言里的类型转换，但是不进行特殊的数据检查和解构。它没有运行时的影响，只是在编译阶段起作用。

TypeScript 类型检测无法做到绝对智能，毕竟程序不能像人一样思考。有时会碰到我们比 TypeScript 更清楚实际类型的情况，比如下面的例子：

```ts
const arrayNumber: number[] = [1, 2, 3, 4];
const greaterThan2: number = arrayNumber.find(num => num > 2); // 提示 ts(2322)
```

其中，greaterThan2 一定是一个数字（确切地讲是 3），因为 arrayNumber 中明显有大于 2 的成员，但静态类型对运行时的逻辑无能为力。

在 TypeScript 看来，greaterThan2 的类型既可能是数字，也可能是 undefined，所以上面的示例中提示了一个 ts(2322) 错误，此时我们不能把类型 undefined 分配给类型 number。

不过，我们可以使用一种笃定的方式——**类型断言**（类似仅作用在类型层面的强制类型转换）告诉 TypeScript 按照我们的方式做类型检查。

比如，我们可以使用 as 语法做类型断言，如下代码所示：

```typescript
const arrayNumber: number[] = [1, 2, 3, 4];
const greaterThan2: number = arrayNumber.find(num => num > 2) as number;
```

**语法**

```typescript
// 尖括号 语法
let someValue: any = "this is a string";
let strLength: number = (<string>someValue).length;

// as 语法
let someValue: any = "this is a string";
let strLength: number = (someValue as string).length;
```

以上两种方式虽然没有任何区别，但是尖括号格式会与react中JSX产生语法冲突，因此我们更推荐使用 as 语法。

好了，对于上面`unknown 类型`赋值的类型也能解决了。

```typescript
function getDogName() {
 let x: unknown;
 return x;
};
const dogName = getDogName();

// 类型断言
let upName = (dogName as string).toLowerCase(); // OK

let upName = (<string>dogName).toLowerCase(); // OK
```

> 告诉解析器我就是这个类型的就可以了。

#### 3.14.3 非空断言

在上下文中当类型检查器无法断定类型时，一个新的后缀表达式操作符 `!` 可以用于断言操作对象是非 null 和非 undefined 类型。**具体而言，x! 将从 x 值域中排除 null 和 undefined 。**

具体看以下示例：

```typescript
let mayNullOrUndefinedOrString: null | undefined | string;
mayNullOrUndefinedOrString!.toString(); // ok
mayNullOrUndefinedOrString.toString(); // ts(2531)
```

```typescript
type NumGenerator = () => number;

function myFunc(numGenerator: NumGenerator | undefined) {
  // Object is possibly ''undefined''.(2532)
  // Cannot invoke an object which is possibly ''undefined''.(2722)
  const num1 = numGenerator(); // Error
  const num2 = numGenerator!(); //OK
}
```

#### 3.14.4 确定赋值断言

允许在实例属性和变量声明后面放置一个 `!` 号，从而告诉 TypeScript 该属性会被明确地赋值。为了更好地理解它的作用，我们来看个具体的例子：

```js
let x: number;
initialize();

// Variable ''x'' is used before being assigned.(2454)
console.log(2 * x); // Error
function initialize() {
  x = 10;
}

```

很明显该异常信息是说变量 x 在赋值前被使用了，要解决该问题，我们可以使用确定赋值断言：

```js
let x!: number;
initialize();
console.log(2 * x); // Ok

function initialize() {
  x = 10;
}
```

通过 `let x!: number;` 确定赋值断言，TypeScript 编译器就会知道该属性会被明确地赋值。

### 3.15 总结

- 类型声明

  - 类型声明是TS非常重要的一个特点

  - 通过类型声明可以指定TS中变量（参数、形参）的类型

  - 指定类型后，当为变量赋值时，TS编译器会自动检查值是否符合类型声明，符合则赋值，否则报错

  - 简而言之，类型声明给变量设置了类型，使得变量只能存储某种类型的值

  - 语法：

    - ```typescript
      let 变量: 类型;

      let 变量: 类型 = 值;

      function fn(参数: 类型, 参数: 类型): 类型{
          ...
      }
      ```

- 自动类型判断

  - TS拥有自动的类型判断机制
  - 当对变量的声明和赋值是同时进行的，TS编译器会自动判断变量的类型
  - 所以如果你的变量的声明和赋值时同时进行的，可以省略掉类型声明

- 类型：

  |  类型   |       例子        |              描述              |
  | :-----: | :---------------: | :----------------------------: |
  | number  |    1, -33, 2.5    |            任意数字            |
  | string  |  ''hi'', "hi", hi   |           任意字符串           |
  | boolean |    true、false    |       布尔值true或false        |
  | 字面量  |      其本身       |  限制变量的值就是该字面量的值  |
  |   any   |        \*         |            任意类型            |
  | unknown |        \*         |         类型安全的any          |
  |  void   | 空值（undefined） |     没有值（或undefined）      |
  |  never  |      没有值       |          不能是任何值          |
  | object  |  {name:''孙悟空''}  |          任意的JS对象          |
  |  array  |      [1,2,3]      |           任意JS数组           |
  |  tuple  |       [4,5]       | 元素，TS新增类型，固定长度数组 |
  |  enum   |    enum{A, B}     |       枚举，TS中新增类型       |

## 4.编译选项

> tsconfig.json 是 TypeScript 项目的配置文件。如果一个目录下存在一个 tsconfig.json 文件，那么往往意味着这个目录就是 TypeScript 项目的根目录。
>
> tsconfig.json 包含 TypeScript 编译的相关配置，通过更改编译配置项，我们可以让 TypeScript 编译出 ES6、ES5、node 的代码。
>
> **tsconfig.json 重要字段**
>
> - files - 设置要编译的文件的名称；
> - include - 设置需要进行编译的文件，支持路径模式匹配；
> - exclude - 设置无需进行编译的文件，支持路径模式匹配；
> - compilerOptions - 设置与编译流程相关的选项。

- 自动编译文件

  - 编译文件时，使用 -w 指令后，TS编译器会自动监视文件的变化，并在文件发生变化时对文件进行重新编译。

  - 示例：

    - ```powershell
      tsc xxx.ts -w
      ```

- 自动编译整个项目

  - 如果直接使用tsc指令，则可以自动将当前项目下的所有ts文件编译为js文件。

  - 但是能直接使用tsc命令的前提时，要先在项目根目录下创建一个ts的配置文件 tsconfig.json

  - tsconfig.json是一个JSON文件，添加配置文件后，只需只需 tsc 命令即可完成对整个项目的编译

  - 配置选项：

    - include

      - 定义希望被编译文件所在的目录

      - 默认值：["\*\*/\*"]

      - 示例：

        - ```json
          "include":["src/**/*", "tests/**/*"]
          ```

        - 上述示例中，所有src目录和tests目录下的文件都会被编译

    - exclude

      - 定义需要排除在外的目录

      - 默认值：["node_modules", "bower_components", "jspm_packages"]

      - 示例：

        - ```json
          "exclude": ["./src/hello/**/*"]
          ```

        - 上述示例中，src下hello目录下的文件都不会被编译

    - extends

      - 定义被继承的配置文件

      - 示例：

        - ```json
          "extends": "./configs/base"
          ```

        - 上述示例中，当前配置文件中会自动包含config目录下base.json中的所有配置信息

    - files

      - 指定被编译文件的列表，只有需要编译的文件少时才会用到

      - 示例：

        - ```json
          "files": [
              "core.ts",
              "sys.ts",
              "types.ts",
              "scanner.ts",
              "parser.ts",
              "utilities.ts",
              "binder.ts",
              "checker.ts",
              "tsc.ts"
            ]
          ```

        - 列表中的文件都会被TS编译器所编译

      - compilerOptions

        - 编译选项是配置文件中非常重要也比较复杂的配置选项

        - 在compilerOptions中包含多个子选项，用来完成对编译的配置

          - 项目选项

            - target

              - 设置ts代码编译的目标版本

              - 可选值：

                - ES3（默认）、ES5、ES6/ES2015、ES7/ES2016、ES2017、ES2018、ES2019、ES2020、ESNext

              - 示例：

                - ```json
                  "compilerOptions": {
                      "target": "ES6"
                  }
                  ```

                - 如上设置，我们所编写的ts代码将会被编译为ES6版本的js代码

            - lib

              - 指定代码运行时所包含的库（宿主环境）

              - 可选值：

                - ES5、ES6/ES2015、ES7/ES2016、ES2017、ES2018、ES2019、ES2020、ESNext、DOM、WebWorker、ScriptHost ......

              - 示例：

                - ```json
                  "compilerOptions": {
                      "target": "ES6",
                      "lib": ["ES6", "DOM"],
                      "outDir": "dist",
                      "outFile": "dist/aa.js"
                  }
                  ```

            - module

              - 设置编译后代码使用的模块化系统

              - 可选值：

                - CommonJS、UMD、AMD、System、ES2020、ESNext、None

              - 示例：

                - ```typescript
                  "compilerOptions": {
                      "module": "CommonJS"
                  }
                  ```

            - outDir

              - 编译后文件的所在目录

              - 默认情况下，编译后的js文件会和ts文件位于相同的目录，设置outDir后可以改变编译后文件的位置

              - 示例：

                - ```json
                  "compilerOptions": {
                      "outDir": "dist"
                  }
                  ```

                - 设置后编译后的js文件将会生成到dist目录

            - outFile

              - 将所有的文件编译为一个js文件

              - 默认会将所有的编写在全局作用域中的代码合并为一个js文件，如果module制定了None、System或AMD则会将模块一起合并到文件之中

              - 示例：

                - ```json
                  "compilerOptions": {
                      "outFile": "dist/app.js"
                  }
                  ```

            - rootDir

              - 指定代码的根目录，默认情况下编译后文件的目录结构会以最长的公共目录为根目录，通过rootDir可以手动指定根目录

              - 示例：

                - ```json
                  "compilerOptions": {
                      "rootDir": "./src"
                  }
                  ```

            - allowJs

              - 是否对js文件编译

            - checkJs

              - 是否对js文件进行检查

              - 示例：

                - ```json
                  "compilerOptions": {
                      "allowJs": true,
                      "checkJs": true
                  }
                  ```

            - removeComments

              - 是否删除注释
              - 默认值：false

            - noEmit

              - 不对代码进行编译
              - 默认值：false

            - sourceMap

              - 是否生成sourceMap
              - 默认值：false

          - 严格检查

            - strict
              - 启用所有的严格检查，默认值为true，设置后相当于开启了所有的严格检查
            - alwaysStrict
              - 总是以严格模式对代码进行编译
            - noImplicitAny
              - 禁止隐式的any类型
            - noImplicitThis
              - 禁止类型不明确的this(比如函数时window调用)
            - strictBindCallApply
              - 严格检查bind、call和apply的参数列表
            - strictFunctionTypes
              - 严格检查函数的类型
            - strictNullChecks
              - 严格的空值检查
            - strictPropertyInitialization
              - 严格检查属性是否初始化

          - 额外检查

            - noFallthroughCasesInSwitch
              - 检查switch语句包含正确的break
            - noImplicitReturns
              - 检查函数没有隐式的返回值
            - noUnusedLocals
              - 检查未使用的局部变量
            - noUnusedParameters
              - 检查未使用的参数

          - 高级

            - allowUnreachableCode
              - 检查不可达代码
              - 可选值：
                - true，忽略不可达代码
                - false，不可达代码将引起错误
            - noEmitOnError
              - 有错误的情况下不进行编译
              - 默认值：false

**超哥的compilerOptions 选项**

```json
{
/*
  tsconfig.json是ts编译器的配置文件，ts编译器可以根据它的信息来对代码进行编译
    "include" 用来指定哪些ts文件需要被编译
      路径：** 表示任意目录
            * 表示任意文件
    "exclude" 不需要被编译的文件目录
        默认值：["node_modules", "bower_components", "jspm_packages"]

*/
  "include": [
    "./src/**/*"
  ],
//  "exclude": [
//    "./src/hello/**/*"
//  ]

  /*
    compilerOptions 编译器的选项
  */
  "compilerOptions": {

    // target 用来指定ts被编译为的ES的版本
    // ''es3'', ''es5'', ''es6'', ''es2015'', ''es2016'', ''es2017'', ''es2018'', ''es2019'', ''es2020'', ''esnext''
    "target": "es2015",
    // module 指定要使用的模块化的规范
    // ''none'', ''commonjs'', ''amd'', ''system'', ''umd'', ''es6'', ''es2015'', ''es2020'', ''esnext''
    "module": "es2015",
    // lib用来指定项目中要使用的库(默认即可)
//    "lib": []
    // outDir 用来指定编译后文件所在的目录
    "outDir": "./dist",
    // 将代码合并为一个文件
    // 设置outFile后，所有的全局作用域中的代码会合并到同一个文件中
    //"outFile": "./dist/app.js"

    // 是否对js文件进行编译，默认是false
//    "allowJs": true,
    // 是否检查js代码是否符合语法规范，默认是false
//    "checkJs": true,
    // 是否移除注释
    "removeComments": true,
    // 不生成编译后的文件
    "noEmit": false,


    // 当有错误时不生成编译后的文件
    "noEmitOnError": true,

    // 所有严格检查的总开关
    "strict": true,

    // 用来设置编译后的文件是否使用严格模式，默认false
    "alwaysStrict": true,

    // 不允许隐式的any类型
    "noImplicitAny": true,

    // 不允许不明确类型的this
    "noImplicitThis": true,

    // 严格的检查空值
    "strictNullChecks": true

  }
}
```

**网上找的compilerOptions 选项**

```json
{
  "compilerOptions": {

    /* 基本选项 */
    "target": "es5",                       // 指定 ECMAScript 目标版本: ''ES3'' (default), ''ES5'', ''ES6''/''ES2015'', ''ES2016'', ''ES2017'', or ''ESNEXT''
    "module": "commonjs",                  // 指定使用模块: ''commonjs'', ''amd'', ''system'', ''umd'' or ''es2015''
    "lib": [],                             // 指定要包含在编译中的库文件
    "allowJs": true,                       // 允许编译 javascript 文件
    "checkJs": true,                       // 报告 javascript 文件中的错误
    "jsx": "preserve",                     // 指定 jsx 代码的生成: ''preserve'', ''react-native'', or ''react''
    "declaration": true,                   // 生成相应的 ''.d.ts'' 文件
    "sourceMap": true,                     // 生成相应的 ''.map'' 文件
    "outFile": "./",                       // 将输出文件合并为一个文件
    "outDir": "./",                        // 指定输出目录
    "rootDir": "./",                       // 用来控制输出目录结构 --outDir.
    "removeComments": true,                // 删除编译后的所有的注释
    "noEmit": true,                        // 不生成输出文件
    "importHelpers": true,                 // 从 tslib 导入辅助工具函数
    "isolatedModules": true,               // 将每个文件做为单独的模块 （与 ''ts.transpileModule'' 类似）.

    /* 严格的类型检查选项 */
    "strict": true,                        // 启用所有严格类型检查选项
    "noImplicitAny": true,                 // 在表达式和声明上有隐含的 any类型时报错
    "strictNullChecks": true,              // 启用严格的 null 检查
    "noImplicitThis": true,                // 当 this 表达式值为 any 类型的时候，生成一个错误
    "alwaysStrict": true,                  // 以严格模式检查每个模块，并在每个文件里加入 ''use strict''

    /* 额外的检查 */
    "noUnusedLocals": true,                // 有未使用的变量时，抛出错误
    "noUnusedParameters": true,            // 有未使用的参数时，抛出错误
    "noImplicitReturns": true,             // 并不是所有函数里的代码都有返回值时，抛出错误
    "noFallthroughCasesInSwitch": true,    // 报告 switch 语句的 fallthrough 错误。（即，不允许 switch 的 case 语句贯穿）

    /* 模块解析选项 */
    "moduleResolution": "node",            // 选择模块解析策略： ''node'' (Node.js) or ''classic'' (TypeScript pre-1.6)
    "baseUrl": "./",                       // 用于解析非相对模块名称的基目录
    "paths": {},                           // 模块名到基于 baseUrl 的路径映射的列表
    "rootDirs": [],                        // 根文件夹列表，其组合内容表示项目运行时的结构内容
    "typeRoots": [],                       // 包含类型声明的文件列表
    "types": [],                           // 需要包含的类型声明文件名列表
    "allowSyntheticDefaultImports": true,  // 允许从没有设置默认导出的模块中默认导入。

    /* Source Map Options */
    "sourceRoot": "./",                    // 指定调试器应该找到 TypeScript 文件而不是源文件的位置
    "mapRoot": "./",                       // 指定调试器应该找到映射文件而不是生成文件的位置
    "inlineSourceMap": true,               // 生成单个 soucemaps 文件，而不是将 sourcemaps 生成不同的文件
    "inlineSources": true,                 // 将代码与 sourcemaps 生成到一个文件中，要求同时设置了 --inlineSourceMap 或 --sourceMap 属性

    /* 其他选项 */
    "experimentalDecorators": true,        // 启用装饰器
    "emitDecoratorMetadata": true          // 为装饰器提供元数据的支持
  }
}

```

## 5.webpack配置

### 5.1 项目基本配置

- 通常情况下，实际开发中我们都需要使用构建工具对代码进行打包，TS同样也可以结合构建工具一起使用，下边以webpack为例介绍一下如何结合构建工具使用TS。

- 步骤：

  1. 初始化项目

     - 进入项目根目录，执行命令 ` npm init -y`
       - 主要作用：创建package.json文件

  2. 下载构建工具

     - `npm i -D webpack webpack-cli webpack-dev-server typescript ts-loader clean-webpack-plugin`
       - 共安装了7个包
         - webpack
           - 构建工具webpack
         - webpack-cli
           - webpack的命令行工具
         - webpack-dev-server
           - webpack的开发服务器
         - typescript
           - ts编译器
         - ts-loader
           - ts加载器，用于在webpack中编译ts文件
         - html-webpack-plugin
           - webpack中html插件，用来自动创建html文件
         - clean-webpack-plugin
           - webpack中的清除插件，每次构建都会先清除目录

  3. 根目录下创建webpack的配置文件webpack.config.js

     - ```javascript
       // 引入一个包
       const path = require(''path'');
       // 引入html插件
       const HTMLWebpackPlugin = require(''html-webpack-plugin'');

       // webpack中的所有的配置信息都应该写在module.exports中
       module.exports = {

           // 指定入口文件
           entry: "./src/index.ts",

           // 指定打包文件所在目录
           output: {
               // 指定打包文件的目录
               path: path.resolve(__dirname, ''dist''),
               // 打包后文件的文件
               filename: "bundle.js",

               // 告诉webpack不使用箭头
               environment:{
                   arrowFunction: false
               },

               clean:true
           },

           // 指定webpack打包时要使用模块
           module: {
               // 指定要加载的规则
               rules: [
                   {
                       // test指定的是规则生效的文件
                       test: /\.ts$/,
                       // 要使用的loader
                       use: [
                            // 配置babel
                            {
                                // 指定加载器
                                loader:"babel-loader",
                                // 设置babel
                                options: {
                                    // 设置预定义的环境
                                    presets:[
                                        [
                                            // 指定环境的插件
                                            "@babel/preset-env",
                                            // 配置信息
                                            {
                                                // 要兼容的目标浏览器
                                                targets:{
                                                    "chrome":"58",
                                                    "ie":"11"
                                                },
                                                // 指定corejs的版本
                                                "corejs":"3",
                                                // 使用corejs的方式 "usage" 表示按需加载
                                                "useBuiltIns":"usage"
                                            }
                                        ]
                                    ]
                                }
                            },
                           ''ts-loader''
                       ],
                       // 要排除的文件
                       exclude: /node-modules/
                   }
               ]
           },

           // 配置Webpack插件
           plugins: [
               new HTMLWebpackPlugin({
                   // title: "这是一个自定义的title"
                   template: "./src/index.html"
               }),
           ],

           // 用来设置引用模块
           resolve: {
               extensions: [''.ts'', ''.js'']
           }

       };
       ```

  4. 根目录下创建tsconfig.json，配置可以根据自己需要

     - ```json
       {
           "compilerOptions": {
               "target": "ES2015",
               "module": "ES2015",
               "strict": true
           }
       }
       ```

  5. 修改package.json添加如下配置

     - ```json
       {
         ...略...
         "scripts": {
           "test": "echo \"Error: no test specified\" && exit 1",
           "build": "webpack",
           "start": "webpack serve --open chrome.exe"
         },
         ...略...
       }
       ```

  6. 在src下创建ts文件，并在并命令行执行`npm run build`对代码进行编译，或者执行`npm start`来启动开发服务器

### 5.2 Babel配置

- 经过一系列的配置，使得TS和webpack已经结合到了一起，除了webpack，开发中还经常需要结合babel来对代码进行转换以使其可以兼容到更多的浏览器，在上述步骤的基础上，通过以下步骤再将babel引入到项目中。

  1. 安装依赖包：

     - `npm i -D @babel/core @babel/preset-env babel-loader core-js`
     - 共安装了4个包，分别是：
       - @babel/core
         - babel的核心工具
       - @babel/preset-env
         - babel的预定义环境
       - @babel-loader
         - babel在webpack中的加载器
       - core-js
         - core-js用来使老版本的浏览器支持新版ES语法

  2. 修改webpack.config.js配置文件

     - ```javascript
       ...略...
       module: {
           rules: [
               {
                   test: /\.ts$/,
                   use: [
                       {
                           loader: "babel-loader",
                           options:{
                               presets: [
                                   [
                                       "@babel/preset-env",
                                       {
                                           "targets":{
                                               "chrome": "58",
                                               "ie": "11"
                                           },
                                           "corejs":"3",
                                           "useBuiltIns": "usage"
                                       }
                                   ]
                               ]
                           }
                       },
                       {
                           loader: "ts-loader",

                       }
                   ],
                   exclude: /node_modules/
               }
           ]
       }
       ...略...
       ```

     - 如此一来，使用ts编译后的文件将会再次被babel处理，使得代码可以在大部分浏览器中直接使用，可以在配置选项的targets中指定要兼容的浏览器版本。

## 6.接口（ interface）

在 TypeScript 中，我们使用接口（Interfaces）来定义对象的类型。

### 6.1 什么是接口

在面向对象语言中，接口（Interfaces）是一个很重要的概念，它是对行为的抽象，而具体如何行动需要由类（classes）去实现（implement）。

TypeScript 中的接口是一个非常灵活的概念，除了可用于[对类的一部分行为进行抽象]以外，也常用于对「对象的形状（Shape）」进行描述。

### 6.2 基本使用

当一个对象类型被多次使用时，一般会使用接口（`interface`）来描述对象的类型，达到复用的目的

- 解释：
  1. 使用 `interface` 关键字来声明接口
  2. 接口名称(比如，此处的 Person)，可以是任意合法的名称
  3. 声明接口后，直接使用接口名称作为类型

```typescript
interface IPerson {
    name: string;
    age: number;
}
let tom: Person = {
    name: ''Tom'',
    age: 25
};
```

上面的例子中，我们定义了一个接口 `IPerson`，接着定义了一个变量 `tom`，它的类型是 `IPerson`。这样，我们就约束了 `tom` 的形状必须和接口 `IPerson` 一致。

接口一般首字母大写。

定义的变量比接口少了一些属性是不允许的：

```typescript
interface Person {
    name: string;
    age: number;
}
let tom: Person = {
    name: ''Tom''
};

// index.ts(6,5): error TS2322: Type ''{ name: string; }'' is not assignable to type ''Person''.
//   Property ''age'' is missing in type ''{ name: string; }''.
```

多一些属性也是不允许的：

```typescript
interface Person {
    name: string;
    age: number;
}

let tom: Person = {
    name: ''Tom'',
    age: 25,
    gender: ''male''
};

// index.ts(9,5): error TS2322: Type ''{ name: string; age: number; gender: string; }'' is not assignable to type ''Person''.
//   Object literal may only specify known properties, and ''gender'' does not exist in type ''Person''.
```

可见，**赋值的时候，变量的形状必须和接口的形状保持一致**。

### 6.3 可选 | 只读属性

```typescript
interface Person {
  readonly name: string;
  age?: number;
}
```

只读属性用于限制只能在对象刚刚创建的时候修改其值。此外 TypeScript 还提供了 `ReadonlyArray<T>` 类型，它与 `Array<T>` 相似，只是把所有可变方法去掉了，因此可以确保数组创建后再也不能被修改。

```typescript
let a: number[] = [1, 2, 3, 4];
let ro: ReadonlyArray<number> = a;
ro[0] = 12; // error!
ro.push(5); // error!
ro.length = 100; // error!
a = ro; // error!
```

### 6.4 任意属性

有时候我们希望一个接口中除了包含必选和可选属性之外，还允许有其他的任意属性，这时我们可以使用 **索引签名** 的形式来满足上述要求。

```typescript
interface Person {
    name: string;
    age?: number;
    [propName: string]: any;
}

let tom: Person = {
    name: ''Tom'',
    gender: ''male''
};
```

需要注意的是，**一旦定义了任意属性，那么确定属性和可选属性的类型都必须是它的类型的子集**

```typescript
interface Person {
    name: string;
    age?: number;
    [propName: string]: string;
}

let tom: Person = {
    name: ''Tom'',
    age: 25,
    gender: ''male''
};

// index.ts(3,5): error TS2411: Property ''age'' of type ''number'' is not assignable to string index type ''string''.
// index.ts(7,5): error TS2322: Type ''{ [x: string]: string | number; name: string; age: number; gender: string; }'' is not assignable to type ''Person''.
//   Index signatures are incompatible.
//     Type ''string | number'' is not assignable to type ''string''.
//       Type ''number'' is not assignable to type ''string''.
```

上例中，任意属性的值允许是 `string`，但是可选属性 `age` 的值却是 `number`，`number` 不是 `string` 的子属性，所以报错了。

另外，在报错信息中可以看出，此时 `{ name: ''Tom'', age: 25, gender: ''male'' }` 的类型被推断成了 `{ [x: string]: string | number; name: string; age: number; gender: string; }`，这是联合类型和接口的结合。

一个接口中只能定义一个任意属性。如果接口中有多个类型的属性，则可以在任意属性中使用联合类型：

```typescript
interface Person {
    name: string;
    age?: number; // 这里真实的类型应该为：number | undefined
    [propName: string]: string | number | undefined;
}

let tom: Person = {
    name: ''Tom'',
    age: 25,
    gender: ''male''
};
```

### 6.5 绕开额外属性检查的方式

#### 6.5.1 类型断言

类型断言的意义就等同于你在告诉程序，你很清楚自己在做什么，此时程序自然就不会再进行额外的属性检查了。

```typescript
interface Props {
  name: string;
  age: number;
  money?: number;
}

let p: Props = {
  name: "兔神",
  age: 25,
  money: -100000,
  girl: false
} as Props; // OK
```

#### 6.5.2 索引签名

> 使用场景：当无法确定对象中有那些属性(或对象中可以出现任意多的属性)
> 使用[key:string] 来约束该接口中允许出现的属性名称。表示只要是string类型的属性名称，都可以出现在对象中
> key只是一个占位符，可以换成任意合法的变量名称

```typescript
 interface AnyObject {
    [key:string]:number
}
let obj1:AnyObject ={
    ''1'':11,
    // ''s'':''ss''
}
//  ||
//  \/
interface AnyObject1<T> {
    [key:string]:T
}
let obj2:AnyObject1<number> ={
    ''1'':11,
    // ''s'':''ss''
}
```

数组接口也是使用了索引签名类型

```ts
interface MyArray<T> {
    [n:number]:T
}

let mayy:MyArray<number> = [1,2]
```

> MyArray模拟了原生的数组接口 并使用[n:number]来作为索引签名类型
> 该签名表示：只要是number类型的键/索引都可以出现在数组中，或者说数组中可以有任意多个元素
> 同时也符合数组索引十number类型的这一前提

## 7. interface vs type

实际上，在大多数的情况下使用接口类型和类型别名的效果等价，但是在某些特定的场景下这两者还是存在很大区别。

> TypeScript 的核心原则之一是对值所具有的结构进行类型检查。 而接口的作用就是为这些类型命名和为你的代码或第三方代码定义数据模型。

> type(类型别名)会给一个类型起个新名字。 type 有时和 interface 很像，但是可以作用于原始值（基本类型），联合类型，元组以及其它任何你需要手写的类型。起别名不会新建一个类型 - 它创建了一个新 名字来引用那个类型。给基本类型起别名通常没什么用，尽管可以做为文档的一种形式使用。

### 7.1 Objects / Functions

两者都可以用来描述对象或函数的类型，但是语法不同。

**Interface**

```typescript
interface Point {
  x: number;
  y: number;
}

interface SetPoint {
  (x: number, y: number): void;
}
```

**Type**

```typescript
type Point = {
  x: number;
  y: number;
};

type SetPoint = (x: number, y: number) => void;
```

### 7.2 Other Types

与接口不同，类型别名还可以用于其他类型，如基本类型（原始值）、联合类型、元组。

```typescript
// primitive
type Name = string;

// object
type PartialPointX = { x: number; };
type PartialPointY = { y: number; };

// union
type PartialPoint = PartialPointX | PartialPointY;

// tuple
type Data = [number, string];

// dom
let div = document.createElement(''div'');
type B = typeof div;
```

### 7.3 接口可以定义多次,类型别名不可以

与类型别名不同，接口可以定义多次，会被自动合并为单个接口。

```typescript
interface Point { x: number; }
interface Point { y: number; }
const point: Point = { x: 1, y: 2 };

```

### 7.4 扩展

#### 7.4.1 基本使用

- 如果两个接口之间有相同的属性或方法，可以将**公共的属性或方法抽离出来，通过继承来实现复用**
- 比如，这两个接口都有 x、y 两个属性，重复写两次，可以，但很繁琐

```ts
interface Point2D { x: number; y: number }
interface Point3D { x: number; y: number; z: number }
```

- 更好的方式:

```ts
interface Point2D { x: number; y: number }
// 扩展 Point2D
interface Point3D extends Point2D {
  z: number
}
```

- 解释：
  1. 使用 `extends`(扩展)关键字实现了接口 Point3D 继承 Point2D
  2. 扩展后，Point3D 就有了 Point2D 的所有属性和方法(此时，Point3D 同时有 x、y、z 三个属性)

#### 7.4.2 和type的区别

两者的扩展方式不同，但并不互斥。接口可以扩展类型别名，同理，类型别名也可以扩展接口。

接口的扩展就是继承，通过 `extends` 来实现。类型别名的扩展就是交叉类型，通过 `&` 来实现。

**接口扩展接口**

```typescript
interface PointX {
    x: number
}

interface Point extends PointX {
    y: number
}
```

**类型别名扩展类型别名**

```typescript
type PointX = {
    x: number
}

type Point = PointX & {
    y: number
}
```

**接口扩展类型别名**

```typescript
type PointX = {
    x: number
}
interface Point extends PointX {
    y: number
}
```

**类型别名扩展接口**

```typescript
interface PointX {
    x: number
}
type Point = PointX & {
    y: number
}
```

## 8.泛型

### 8.1 基本介绍

定义一个函数或类时，有些情况下无法确定其中要使用的具体类型（返回值、参数、属性的类型不能确定），此时泛型便能够发挥作用。

- 举个例子：

  - ```typescript
    function identity (arg: any): any{
    	return arg;
    }
    ```

  - 上例中，identity 函数有一个参数类型不确定，但是能确定的时其返回值的类型和参数的类型是相同的，由于类型不确定所以参数和返回值均使用了any，但是很明显这样做是不合适的，首先使用any会关闭TS的类型检查，其次这样设置也不能体现出参数和返回值是相同的类型

  - 使用泛型：
    为了解决上面的这些问题，我们**使用泛型对上面的代码进行重构**。和我们的定义不同，这里用了一个 类型 T，这个 **T 是一个抽象类型，只有在调用的时候才确定它的值**。

  - ```typescript
    function identity<T>(arg: T): T {
      return arg;
    }
    ```

  - 1. 语法：在函数名称的后面添加 `<>`(尖括号)，**尖括号中添加类型变量**，比如此处的 Type
    2. **类型变量 Type，是一种特殊类型的变量，它处理类型而不是值**
    3. **该类型变量相当于一个类型容器**，能够捕获用户提供的类型(具体是什么类型由用户调用该函数时指定)
    4. 因为 Type 是类型，因此可以将其作为函数参数和返回值的类型，表示参数和返回值具有相同的类型
    5. 类型变量 Type，可以是任意合法的变量名称

  - 除了 `T` 之外，以下是常见泛型变量代表的意思：

    - K（Key）：表示对象中的键类型；
    - V（Value）：表示对象中的值类型；
    - E（Element）：表示元素类型。
      ![image-20220807133943971](https://i0.hdslb.com/bfs/album/f0875f26e68c8533ab32d23a82bbae11e2232b50.png)

  - 那么如何使用上边的函数呢？

    - 方式一（直接使用）：

      - ```typescript
        identity(10)
        ```

      - 1. 在调用泛型函数时，**可以省略 `<类型>` 来简化泛型函数的调用**
        2. 此时，TS 内部会采用一种叫做**类型参数推断**的机制，来根据传入的实参自动推断出类型变量 Type 的类型
        3. 比如，传入实参 10，TS 会自动推断出变量 num 的类型 number，并作为 Type 的类型

        > - 推荐：使用这种简化的方式调用泛型函数，使代码更短，更易于阅读
        > - 说明：**当编译器无法推断类型或者推断的类型不准确时，就需要显式地传入类型参数**

    - 方式二（指定类型）：

      - ```typescript
        identity<number>(10)
        ```

      - 1. 语法：在函数名称的后面添加 `<>`(尖括号)，**尖括号中指定具体的类型**，比如，此处的 number

        2. 当传入类型 number 后，这个类型就会被函数声明时指定的类型变量 Type 捕获到

        3. 此时，Type 的类型就是 number，所以，函数 id 参数和返回值的类型也都是 number

           > - 同样，如果传入类型 string，函数 id 参数和返回值的类型就都是 string
           > - 这样，通过泛型就做到了让 id 函数与多种不同的类型一起工作，**实现了复用的同时保证了类型安全**

  - 其实并不是只能定义一个类型变量，我们可以引入希望定义的任何数量的类型变量。比如我们引入一个新的类型变量 `U`，用于扩展我们定义的 `identity` 函数：

    - ```typescript
      function identity <T, U>(value: T, message: U) : T {
        console.log(message);
        return value;
      }
      console.log(identity<Number, string>(68, "Semlinker"));
      ```

      ![image-20220807134038387](https://i0.hdslb.com/bfs/album/1d646c21096038011017b93333d8fecd97639e4f.png)

    - 使用泛型时，完全可以将泛型当成是一个普通的类去使用

  - 类中同样可以使用泛型：

    - ```typescript
      class MyClass<T>{
          prop: T;

          constructor(prop: T){
              this.prop = prop;
          }
      }
      ```

### 8.2 泛型约束

- 默认情况下，泛型函数的类型变量 Type 可以代表多个类型，这导致无法访问任何属性
- 比如，id(''a'') 调用函数时获取参数的长度：

```ts
function id<Type>(value: Type): Type {
  console.log(value.length)
  return value
}

id(''a'')
```

- 解释：Type 可以代表任意类型，无法保证一定存在 length 属性，比如 number 类型就没有 length
- 此时，就需要**为泛型添加约束来`收缩类型`(缩窄类型取值范围)**
- 添加泛型约束收缩类型，主要有以下两种方式：1 指定更加具体的类型 2 添加约束

#### 8.2.1 指定更加具体的类型

比如，将类型修改为 `Type[]`(Type 类型的数组)，因为只要是数组就一定存在 length 属性，因此就可以访问了

```ts
function id<Type>(value: Type[]): Type[] {
  console.log(value.length)
  return value
}
```

#### 8.2.2 添加约束

```ts
// 创建一个接口
interface ILength { length: number }

// Type extends ILength 添加泛型约束
// 解释：表示传入的 类型 必须满足 ILength 接口的要求才行，也就是得有一个 number 类型的 length 属性
function id<Type extends ILength>(value: Type): Type {
  console.log(value.length)
  return value
}
```

- 解释:
  1. 创建描述约束的接口 ILength，该接口要求提供 length 属性
  2. 通过 `extends` 关键字使用该接口，为泛型(类型变量)添加约束
  3. 该约束表示：**传入的类型必须具有 length 属性**
- 注意:传入的实参(比如，数组)只要有 length 属性即可（类型兼容性)

### 8.3 泛型接口

泛型接口：接口也可以配合泛型来使用，以增加其灵活性，增强其复用性

```ts
interface IdFunc<Type> {
  id: (value: Type) => Type
  ids: () => Type[]
}

let obj: IdFunc<number> = {
  id(value) { return value },
  ids() { return [1, 3, 5] }
}
```

- 解释:
  1. 在接口名称的后面添加 `<类型变量>`，那么，这个接口就变成了泛型接口。
  2. 接口的类型变量，对接口中所有其他成员可见，也就是**接口中所有成员都可以使用类型变量**。
  3. 使用泛型接口时，**需要显式指定具体的类型**(比如，此处的 IdFunc)。
  4. 此时，id 方法的参数和返回值类型都是 number;ids 方法的返回值类型是 number[]。

**JS 中的泛型接口**

实际上，JS 中的数组在 TS 中就是一个泛型接口。

```ts
const strs = [''a'', ''b'', ''c'']
// 鼠标放在 forEach 上查看类型
strs.forEach

const nums = [1, 3, 5]
// 鼠标放在 forEach 上查看类型
nums.forEach
```

- 解释:当我们在使用数组时，TS 会根据数组的不同类型，来自动将类型变量设置为相应的类型
- 技巧:可以通过 Ctrl + 鼠标左键来查看具体的类型信息。', 'https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg@master/blog/coverImage/6437aa40-7fc1-4a08-abd1-d27763e49a12.png', 6, 0, 0, '2026-03-03 14:57:39', '2026-03-03 16:55:44')
ON CONFLICT DO NOTHING;

INSERT INTO "articles" ("id", "user_id", "category_id", "title", "summary", "content", "cover_image", "view_count", "favorite_count", "comment_count", "created_at", "updated_at") VALUES
  (4, 1, 1, 'React生命周期', '本文系统梳理 React 类组件生命周期的各个阶段、常用钩子函数与执行顺序，并结合函数组件与 Hooks 对应关系，帮助开发者理解组件渲染、更新与卸载原理，掌握实际开发中的正确使用场景。', '## 1.简介

组件从创建到死亡，会经过一些特定的阶段

React组件中包含一系列钩子函数{生命周期回调函数}，会在特定的时刻调用

我们在定义组件的时候，会在特定的声明周期回调函数中，做特定的工作

在 React 中为我们提供了一些生命周期钩子函数，让我们能在 React 执行的重要阶段，在钩子函数中做一些事情。那么在 React 的生命周期中，有哪些钩子函数呢，我们来总结一下

**react生命周期(旧)**

```js
1. 初始化阶段: 由ReactDOM.render()触发---初次渲染
    1.	constructor()
    2.	componentWillMount()
    3.	render()
    4.	componentDidMount() =====> 常用
                        一般在这个钩子中做一些初始化的事，例如：开启定时器、发送网络请求、订阅消息
2. 更新阶段: 由组件内部this.setSate()或父组件render触发
    1.	shouldComponentUpdate()
    2.	componentWillUpdate()
    3.	render() =====> 必须使用的一个
    4.	componentDidUpdate()
3. 卸载组件: 由ReactDOM.unmountComponentAtNode()触发
    1.	componentWillUnmount()  =====> 常用
        一般在这个钩子中做一些收尾的事，例如：关闭定时器、取消订阅消息
```

![react生命周期(旧)](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031501438.png)

在最新的react版本中，有些生命周期钩子被抛弃了，具体函数如下：

- `componentWillMount`
- `componentWillReceiveProps`
- `componentWillUpdate`

这些生命周期方法经常被误解和滥用；此外，我们预计，在异步渲染中，它们潜在的误用问题可能更大。我们将在即将发布的版本中为这些生命周期添加 “UNSAFE\_” 前缀。（这里的 “unsafe” 不是指安全性，而是表示使用这些生命周期的代码在 React 的未来版本中更有可能出现 bug，尤其是在启用异步渲染之后。）

由此可见，新版本中并不推荐持有这三个函数，取而代之的是带有UNSAFE* 前缀的三个函数，比如: UNSAFE* componentWillMount。即便如此，其实React官方还是不推荐大家去使用，在以后版本中有可能会去除这几个函数。

**react生命周期(新)**

```js
1. 初始化阶段: 由ReactDOM.render()触发---初次渲染
    1.	constructor()
    2.	getDerivedStateFromProps
    3.	render()
    4.	componentDidMount() =====> 常用
      一般在这个钩子中做一些初始化的事，例如：开启定时器、发送网络请求、订阅消息
2. 更新阶段: 由组件内部this.setSate()或父组件重新render触发
    1.	getDerivedStateFromProps
    2.	shouldComponentUpdate()
    3.	render()
    4.	getSnapshotBeforeUpdate
    5.	componentDidUpdate()
3. 卸载组件: 由ReactDOM.unmountComponentAtNode()触发
    1.	componentWillUnmount()  =====> 常用
      一般在这个钩子中做一些收尾的事，例如：关闭定时器、取消订阅消息
```

![image-20221023222949399](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031502043.png)

## 2.初始化阶段

**在组件实例被创建并插入到dom中时，生命周期调用顺序如下**

**旧生命周期：**

1. constructor（props）
2. componentWillMount（）-------------可以用但是不建议使用
3. render（）
4. componentDidMount（）

**新生命周期：**

1. constructor（props）
2. `static getDerivedStateFromProps（props，state）`--替代了`componentWillReceiveProps`
3. render（）
4. componentDidMount（）

### 2.1 constructor

**数据的初始化。**

接收props和context，当想在函数内使用这两个参数需要在super传入参数，当使用constructor时必须使用super，否则可能会有this的指向问题，如果不初始化state或者不进行方法绑定，则可以不为组件实现构造函数；

避免将 props 的值复制给 state！这是一个常见的错误：

```js
constructor(props) {
 super(props);
 // 不要这样做
 this.state = { color: props.color };
}
```

如此做毫无必要（可以直接使用 this.props.color），同时还产生了 bug（更新 prop 中的 color 时，并不会影响 state）。

现在我们通常不会使用 `constructor` 属性，而是改用类加箭头函数的方法，来替代 `constructor`

例如，我们可以这样初始化 `state`

```js
state = {
	count: 0
};
```

### 2.2 componentWillMount（即将废弃）

**该方法只在挂载的时候调用一次，表示组件将要被挂载，并且在 `render` 方法之前调用。**

> 如果存在 `getDerivedStateFromProps` 和 `getSnapshotBeforeUpdate` 就不会执行生命周期`componentWillMount`。

​ 在服务端渲染唯一会调用的函数，代表已经初始化数据但是没有渲染dom，因此在此方法中同步调用 `setState()` 不会触发额外渲染。

**这个方法在 React 18版本中将要被废弃，官方解释是在 React 异步机制下，如果滥用这个钩子可能会有 Bug**

### 2.3 static getDerivedStateFromProps（新钩子）

**从props获取state。**

替代了`componentWillReceiveProps，`此方法适用于[罕见的用例](https://zh-hans.reactjs.org/blog/2018/06/07/you-probably-dont-need-derived-state.html#when-to-use-derived-state)，即 state 的值在任何时候都取决于 props。

这个是 React 新版本中新增的2个钩子之一，据说很少用。

1. 首先，该函数会在调用 render 方法之前调用，并且在初始挂载及后续更新时都会被调用；

2. 该函数必须是静态的；

3. 给组件传递的数据（props）以及组件状态（state），会作为参数到这个函数中；

4. 该函数也必须有返回值，返回一个Null或者state对象。因为初始化和后续更新都会执行这个方法，因此在这个方法返回state对象，就相当于将原来的state进行了覆盖，所以倒是修改状态不起作用。

> 注意：`state` 的值在任何时候都取决于传入的 `props` ，不会再改变

如下

```js
static getDerivedStateFromProps(props, state) {
    return null
}
ReactDOM.render(<Count count="109"/>,document.querySelector(''.test''))
```

`count` 的值不会改变，一直是 109

> [React的生命周期 - 简书](https://www.jianshu.com/p/b331d0e4b398)
>
> 老版本中的componentWillReceiveProps()方法判断前后两个 props 是否相同，如果不同再将新的 props 更新到相应的 state 上去。这样做一来会破坏 state 数据的单一数据源，导致组件状态变得不可预测，另一方面也会增加组件的重绘次数。
>
> 这两者最大的不同就是:
> 在 componentWillReceiveProps 中，我们一般会做以下两件事，一是根据 props 来更新 state，二是触发一些回调，如动画或页面跳转等。
>
> 1. 在老版本的 React 中，这两件事我们都需要在 componentWillReceiveProps 中去做。
> 2. 而在新版本中，官方将更新 state 与触发回调重新分配到了 getDerivedStateFromProps 与 componentDidUpdate 中，使得组件整体的更新逻辑更为清晰。而且在 getDerivedStateFromProps 中还禁止了组件去访问 this.props，强制让开发者去比较 nextProps 与 prevState 中的值，以确保当开发者用到 getDerivedStateFromProps 这个生命周期函数时，就是在根据当前的 props 来更新组件的 state，而不是去做其他一些让组件自身状态变得更加不可预测的事情。

### 2.4 render

**class组件中唯一必须实现的方法。**

> render函数会插入jsx生成的dom结构，react会生成一份虚拟dom树，在每一次组件更新时，在此react会通过其diff算法比较更新前后的新旧DOM树，比较以后，找到最小的有差异的DOM节点，并重新渲染。

> 注意：避免在 `render` 中使用 `setState` ，否则会死循环

当render被调用时，他会检查this.props.和this.state的变化并返回以下类型之一：

1. 通过jsx创建的react元素
2. 数组或者fragments：使得render可以返回多个元素
3. Portals:可以渲染子节点到不同的dom树上
4. 字符串或数值类型：他们在dom中会被渲染为文本节点
5. 布尔类型或者null：什么都不渲染

### 2.5 componentDidMount

**在组件挂在后（插入到dom树中）后立即调用**

`componentDidMount` 的执行意味着初始化挂载操作已经基本完成，它主要用于组件挂载完成后做某些操作

这个挂载完成指的是：组件插入 DOM tree

​ 可以在这里调用Ajax请求，返回的数据可以通过setState使组件重新渲染，或者添加订阅，但是要在conponentWillUnmount中取消订阅

### 2.6 初始化阶段总结

执行顺序 `constructor` -> `getDerivedStateFromProps` 或者 `componentWillMount` -> `render` -> `componentDidMount`

![image-20221023223048451](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031502553.png)

## 3.更新阶段

**当组件的 props 或 state 发生变化时会触发更新。**

**旧生命周期：**

1. componentWillReceiveProps (nextProps)------------------可以用但是不建议使用

2. shouldComponentUpdate（nextProps,nextState）

3. componetnWillUpdate（nextProps,nextState）----------------可以用但是不建议使用

4. render（）

5. componentDidUpdate（prevProps,precState,snapshot）

**新生命周期：**

1. static getDerivedStateFromProps（nextProps, prevState）
2. shouldComponentUpdate（nextProps,nextState）
3. render（）
4. getSnapshotBeforeUpdate（prevProps,prevState）
5. componentDidUpdate（prevProps,precState,snapshot）

### 3.1 componentWillReceiveProps (即将废弃)

**在已挂载的组件接收新的props之前调用。**

通过对比nextProps和this.props，将nextProps的state为当前组件的state，从而重新渲染组件，可以在此方法中使用this.setState改变state。

```js
componentWillReceiveProps (nextProps) {
    nextProps.openNotice !== this.props.openNotice&&this.setState({
        openNotice:nextProps.openNotice
    }，() => {
      console.log(this.state.openNotice:nextProps)
      //将state更新为nextProps,在setState的第二个参数（回调）可以打         印出新的state
    })
}
```

> 请注意，如果父组件导致组件重新渲染，即使 props 没有更改，也会调用此方法。如果只想处理更改，请确保进行当前值与变更值的比较。
>
> React 不会针对初始 props 调用 UNSAFE_componentWillReceiveProps()。组件只会在组件的 props 更新时调用此方法。调用 this.setState() 通常不会触发该生命周期。

### 3.2 shouldComponentUpdate

在渲染之前被调用，默认返回为true。

​ 返回值是判断组件的输出是否受当前state或props更改的影响，默认每次state发生变化都重新渲染，首次渲染或使用forceUpdate(使用`this.forceUpdate()`)时不被调用。

> 他主要用于性能优化，会对 props 和 state 进行浅层比较，并减少了跳过必要更新的可能性。不建议深层比较，会影响性能。如果返回false，则不会调用componentWillUpdate、render和componentDidUpdate

- 唯一用于控制组件重新渲染的生命周期，由于在react中，setState以后，state发生变化，组件会进入重新渲染的流程，在这里return false可以阻止组件的更新，但是不建议，建议使用 PureComponent
- 因为react父组件的重新渲染会导致其所有子组件的重新渲染，这个时候其实我们是不需要所有子组件都跟着重新渲染的，因此需要在子组件的该生命周期中做判断

### 3.3 componentWillUpdate (即将废弃)

**当组件接收到新的props和state会在渲染前调用，初始渲染不会调用该方法。**

​ shouldComponentUpdate返回true以后，组件进入重新渲染的流程，进入componentWillUpdate，不能在这使用setState，在函数返回之前不能执行任何其他更新组件的操作

> 此方法可以替换为 `componentDidUpdate()`。如果你在此方法中读取 DOM 信息（例如，为了保存滚动位置），则可以将此逻辑移至 `getSnapshotBeforeUpdate()` 中。

### 3.4 getSnapshotBeforeUpdate（新钩子）

**在最近一次的渲染输出之前被提交之前调用，也就是即将挂载时调用，替换componetnWillUpdate。**

相当于淘宝购物的快照，会保留下单前的商品内容，在 React 中就相当于是 即将更新前的状态

它可以使组件在 DOM 真正更新之前捕获一些信息（例如滚动位置），此生命周期返回的任何值都会作为参数传递给 `componentDidUpdate()`。如不需要传递任何值，那么请返回 null

> 和componentWillUpdate的区别
>
> - 在 React 开启异步渲染模式后，在 render 阶段读取到的 DOM 元素状态并不总是和 commit 阶段相同，这就导致在componentDidUpdate 中使用 componentWillUpdate 中读取到的 DOM 元素状态是不安全的，因为这时的值很有可能已经失效了。
> - getSnapshotBeforeUpdate 会在最终的 render 之前被调用，也就是说getSnapshotBeforeUpdate 中读取到的 DOM 元素状态是可以保证与 componentDidUpdate 中一致的。

### 3.5 componentDidUpdate

**组件在更新完毕后会立即被调用，首次渲染不会调用**

可以在该方法调用setState，但是要包含在条件语句中，否则一直更新会造成死循环。

当组件更新后，可以在此处对 DOM 进行操作。如果对更新前后的props进行了比较，可以进行网络请求。（当 props 未发生变化时，则不会执行网络请求）。

```javascript
componentDidUpdate(prevProps,prevState,snapshotValue) {
  // 典型用法（不要忘记比较 props）：
  if (this.props.userID !== prevProps.userID) {
    this.fetchData(this.props.userID);
  }
}
```

> 如果组件实现了 `getSnapshotBeforeUpdate()` 生命周期（不常用），则它的返回值将作为 `componentDidUpdate()` 的第三个参数 “snapshotValue” 参数传递。否则此参数将为 undefined。如果返回false就不会调用这个函数。

### 3.6 getSnapshotBeforeUpdate使用场景

在一个区域内，定时的输出以行话，如果内容大小超过了区域大小，就出现滚动条，但是内容不进行移动

![BeforeGender](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031502535.gif)

如上面的动图：区域内部的内容展现没有变化，但是可以看见滚动条在变化，也就是说上面依旧有内容在输出，只不过不在这个区域内部展现。

1.首先我们先实现定时输出内容

我们可以使用state状态，改变新闻后面的值，但是为了同时显示这些内容，我们应该为state的属性定义一个数组。并在创建组件之后开启一个定时器，不断的进行更新state。更新渲染组件

```js
 class New extends React.Component{

        state = {num:[]};

        //在组件创建之后,开启一个定时任务
        componentDidMount(){
            setInterval(()=>{
                let {num} = this.state;
                const news = (num.length+1);
                this.setState({num:[news,...num]});
            },2000);
        }

        render(){
            return (
                <div ref = "list" className = "list">{
                    this.state.num.map((n,index)=>{
                    return <div className="news" key={index} >新闻{n}</div>
                    })
                }</div>
            )
        }
  }
  ReactDOM.render(<New />,document.getElementById("div"));
```

2.接下来就是控制滚动条了

我们在组件渲染到DOM之前获取组件的高度，然后用组件渲染之后的高度减去之前的高度就是一条新的内容的高度，这样在不断的累加到滚动条位置上。

```js
getSnapshotBeforeUpdate(){
	return this.refs.list.scrollHeight;
}

componentDidUpdate(preProps,preState,height){
	this.refs.list.scrollTop += (this.refs.list.scrollHeight - height);
}
```

这样就实现了这个功能。

## 4.卸载组件

**当组件从 DOM中移除时会调用如下方法**

### 4.1 componentWillUnmount

**在组件卸载和销毁之前调用**

> 使用这样的方式去卸载`ReactDOM.unmountComponentAtNode(document.getElementById(''test''))`

​ 在这执行必要的清理操作，例如，清除timer（setTimeout,setInterval），取消网络请求，或者取消在componentDidMount的订阅，移除所有监听

有时候我们会碰到这个warning:

```js
Can only update a mounted or mounting component. This usually means you called setState() on an unmounted component. This is a   no-op. Please check the code for the undefined component.
```

原因：因为你在组件中的ajax请求返回setState,而你组件销毁的时候，请求还未完成，因此会报warning

解决方法：

```javascript
componentDidMount() {
    this.isMount === true
    axios.post().then((res) => {
    this.isMount && this.setState({   // 增加条件ismount为true时
      aaa:res
    })
})
}
componentWillUnmount() {
    this.isMount === false
}
```

`componentWillUnmount()` 中不应调用 `setState()`，因为该组件将永远不会重新渲染。组件实例卸载后，将永远不会再挂载它。', 'https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg@master/blog/coverImage/fdf8b1fc-840d-497d-b56d-ed8e0a57907f.png', 1, 0, 0, '2026-03-03 15:09:41', '2026-03-03 16:55:34')
ON CONFLICT DO NOTHING;

INSERT INTO "articles" ("id", "user_id", "category_id", "title", "summary", "content", "cover_image", "view_count", "favorite_count", "comment_count", "created_at", "updated_at") VALUES
  (5, 1, 1, 'react-Hook基本介绍和使用', '本文详细介绍 React Hook 的诞生背景、核心规则与常用 Hook（如 useState、useEffect、useRef 等）的用法、原理及实战场景，帮助开发者从类组件平滑过渡到函数组件，写出更简洁、可复用的 React 代码。', '_Hook_ 是 React 16.8 的新增特性。它可以让你在不编写 class 的情况下使用 state 以及其他的 React 特性。

## 1.准备

### 1.1 什么是 Hook

Hooks 译为钩子，Hooks 就是在函数组件内，负责钩进外部功能的函数。

React 提供了一些常用钩子，React 也支持自定义钩子，这些钩子都是用于为函数引入外部功能。

当我们在组件中，需要引入外部功能时，就可以使用 React 提供的钩子，或者自定义钩子。

### 1.2 动机

**在组件之间复用状态逻辑很难**
React 没有提供将可复用性行为“附加”到组件的途径（例如，把组件连接到 store）。
你可以使用 Hook 从组件中提取状态逻辑，使得这些逻辑可以单独测试并复用。Hook 使你在无需修改组件结构的情况下复用状态逻辑。 这使得在组件间或社区内共享 Hook 变得更便捷。
**复杂组件变得难以理解**
我们经常维护一些组件，组件起初很简单，但是逐渐会被状态逻辑和副作用充斥。每个生命周期常常包含一些不相关的逻辑。
Hook 将组件中相互关联的部分拆分成更小的函数（比如设置订阅或请求数据），而并非强制按照生命周期划分。你还可以使用 reducer 来管理组件的内部状态，使其更加可预测。

**难以理解的 class**
你必须去理解 JavaScript 中 this 的工作方式，这与其他语言存在巨大差异。还不能忘记绑定事件处理器。
class 不能很好的压缩，并且会使热重载出现不稳定的情况。因此，我们想提供一个使代码更易于优化的 API。
为了解决这些问题，Hook 使你在非 class 的情况下可以使用更多的 React 特性。 从概念上讲，React 组件一直更像是函数。而 Hook 则拥抱了函数，同时也没有牺牲 React 的精神原则。Hook 提供了问题的解决方案，无需学习复杂的函数式或响应式编程技术。

### 1.3 Hook API

- [基础 Hook](https://zh-hans.reactjs.org/docs/hooks-reference.html#basic-hooks)
  - [`useState`](https://zh-hans.reactjs.org/docs/hooks-reference.html#usestate)
  - [`useEffect`](https://zh-hans.reactjs.org/docs/hooks-reference.html#useeffect)
  - [`useContext`](https://zh-hans.reactjs.org/docs/hooks-reference.html#usecontext)
- [额外的 Hook](https://zh-hans.reactjs.org/docs/hooks-reference.html#additional-hooks)
  - [`useReducer`](https://zh-hans.reactjs.org/docs/hooks-reference.html#usereducer)
  - [`useCallback`](https://zh-hans.reactjs.org/docs/hooks-reference.html#usecallback)
  - [`useMemo`](https://zh-hans.reactjs.org/docs/hooks-reference.html#usememo)
  - [`useRef`](https://zh-hans.reactjs.org/docs/hooks-reference.html#useref)
  - [`useImperativeHandle`](https://zh-hans.reactjs.org/docs/hooks-reference.html#useimperativehandle)
  - [`useLayoutEffect`](https://zh-hans.reactjs.org/docs/hooks-reference.html#uselayouteffect)
  - [`useDebugValue`](https://zh-hans.reactjs.org/docs/hooks-reference.html#usedebugvalue)
  - [`useDeferredValue`](https://zh-hans.reactjs.org/docs/hooks-reference.html#usedeferredvalue)
  - [`useTransition`](https://zh-hans.reactjs.org/docs/hooks-reference.html#usetransition)
  - [`useId`](https://zh-hans.reactjs.org/docs/hooks-reference.html#useid)
- [Library Hooks](https://zh-hans.reactjs.org/docs/hooks-reference.html#library-hooks)
  - [`useSyncExternalStore`](https://zh-hans.reactjs.org/docs/hooks-reference.html#usesyncexternalstore)
  - [`useInsertionEffect`](https://zh-hans.reactjs.org/docs/hooks-reference.html#useinsertioneffect)

### 1.4 什么时候会用 Hook

如果你在编写函数组件并意识到需要向其添加一些 state，以前的做法是必须将其转化为 class。现在你可以在现有的函数组件中使用 Hook。

**注意：**

在组件中有些特殊的规则，规定什么地方能使用 Hook，什么地方不能使用。我们将在 [Hook 规则](https://zh-hans.reactjs.org/docs/hooks-rules.html)中学习它们。

## 2.使用 State Hook

### 2.1 声明 State 变量

首先我们需要明确一点，函数式组件**没有**自己的 `this`

在 class 中，我们通过在构造函数中设置 `this.state` 为 `{ count: 0 }` 来初始化 `count` state 为 `0`：

```js
class Example extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      count: 0
    };
  }
```

在函数组件中，我们没有 `this`，所以我们不能分配或读取 `this.state`。我们直接在组件中调用 `useState` Hook：

```js
import React, { useState } from ''react'';

function Example() {
  // 声明一个叫 “count” 的 state 变量
  const [count, setCount] = useState(0);
  console.log(count, setCount)
}
```

![image-20221027201435122](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031513518.png)

**`调用 useState` 方法的时候做了什么?** 它定义一个 “state 变量”。我们的变量叫 `count`， 但是我们可以叫他任何名字，比如 `banana`。这是一种在函数调用时保存变量的方式 —— `useState` 是一种新方法，它与 class 里面的 `this.state` 提供的功能完全相同。一般来说，在函数退出后变量就会”消失”，而 state 中的变量会被 React 保留。

**`useState` 需要哪些参数？** `useState()` 方法里面唯一的参数就是初始 state。不同于 class 的是，我们可以按照需要使用数字或字符串对其进行赋值，而不一定是对象。在示例中，只需使用数字来记录用户点击次数，所以我们传了 `0` 作为变量的初始 state。（如果我们想要在 state 中存储两个不同的变量，只需调用 `useState()` 两次即可。）

**`useState` 方法的返回值是什么？** 返回值为：当前 state 以及更新 state 的函数。这就是我们写 `const [count, setCount] = useState()` 的原因。这与 class 里面 `this.state.count` 和 `this.setState` 类似，唯一区别就是你需要成对的获取它们。如果你不熟悉我们使用的语法，我们会在[本章节的底部](https://zh-hans.reactjs.org/docs/hooks-state.html#tip-what-do-square-brackets-mean)介绍它。

> 简单说
>
> 它让函数式组件能够维护自己的 `state` ，它**接收一个参数**，作为**初始化** `state` 的值，赋值给 `count`，因此 `useState` 的初始值只有**第一次有效**，它所映射出的两个变量 `count` 和 `setCount` 我们可以理解为 `setState` 来使用
>
> **useState 能够返回一个数组，第一个元素是 state ，第二个是更新 state 的函数**

既然我们知道了 `useState` 的作用，我们的示例应该更容易理解了：

我们声明了一个叫 `count` 的 state 变量，然后把它设为 `0`。React 会在重复渲染时记住它当前的值，并且提供最新的值给我们的函数。我们可以通过调用 `setCount` 来更新当前的 `count`。

> 注意
>
> 你可能想知道：为什么叫 `useState` 而不叫 `createState`?
>
> “Create” 可能不是很准确，因为 state 只在组件首次渲染的时候被创建。在下一次重新渲染时，`useState` 返回给我们当前的 state。否则它就不是 “state”了！这也是 Hook 的名字*总是*以 `use` 开头的一个原因。我们将在后面的 [Hook 规则](https://zh-hans.reactjs.org/docs/hooks-rules.html)中了解原因。

### 2.2 读取 State

当我们想在 class 中显示当前的 count，我们读取 `this.state.count`：

```html
  <p>You clicked {this.state.count} times</p>
```

在函数中，我们可以直接用 `count`:

```html
<p>You clicked {count} times</p>
```

### 2.3 更新 State

在 class 中，我们需要调用 `this.setState()` 来更新 `count` 值：

```jsx
  <button onClick={() => this.setState({ count: this.state.count + 1 })}>
    Click me
  </button>
```

在函数中，我们已经有了 `setCount` 和 `count` 变量，所以我们不需要 `this`:

```jsx
<button onClick={() => setCount(count + 1)}>
    Click me
 </button>
```

### 2.4 使用多个 state 变量

将 state 变量声明为一对 `[something, setSomething]` 也很方便，因为如果我们想使用多个 state 变量，它允许我们给不同的 state 变量取不同的名称：

```js
function ExampleWithManyStates() {
  // 声明多个 state 变量
  const [age, setAge] = useState(42);
  const [fruit, setFruit] = useState(''banana'');
  const [todos, setTodos] = useState([{ text: ''学习 Hook'' }]);
```

在以上组件中，我们有局部变量 `age`，`fruit` 和 `todos`，并且我们可以单独更新它们：

```js
  function handleOrangeClick() {
    // 和 this.setState({ fruit: ''orange'' }) 类似
    setFruit(''orange'');
  }
```

你**不必**使用多个 state 变量。State 变量可以很好地存储对象和数组，因此，你仍然可以将相关数据分为一组。然而，不像 class 中的 `this.setState`，更新 state 变量总是*替换*它而不是合并它。

### 2.5 总结

现在让我们来**仔细回顾一下学到的知识**，看下我们是否真正理解了。

```js
 1:  import React, { useState } from ''react'';
 2:
 3:  function Example() {
 4:    const [count, setCount] = useState(0);
 5:
 6:    return (
 7:      <div>
 8:        <p>You clicked {count} times</p>
 9:        <button onClick={() => setCount(count + 1)}>
10:         Click me
11:        </button>
12:      </div>
13:    );
14:  }
```

- **第一行:** 引入 React 中的 `useState` Hook。它让我们在函数组件中存储内部 state。
- **第四行:** 在 `Example` 组件内部，我们通过调用 `useState` Hook 声明了一个新的 state 变量。它返回一对值给到我们命名的变量上。我们把变量命名为 `count`，因为它存储的是点击次数。我们通过传 `0` 作为 `useState` 唯一的参数来将其初始化为 `0`。第二个返回的值本身就是一个函数。它让我们可以更新 `count` 的值，所以我们叫它 `setCount`。
- **第九行:** 当用户点击按钮后，我们传递一个新的值给 `setCount`。React 会重新渲染 `Example` 组件，并把最新的 `count` 传给它。

乍一看这似乎有点太多了。不要急于求成！如果你有不理解的地方，请再次查看以上代码并从头到尾阅读。我们保证一旦你试着”忘记” class 里面 state 是如何工作的，并用新的眼光看这段代码，就容易理解了。

## 3.使用 Effect Hook

### 3.1 副作用

React组件有部分逻辑都可以直接编写到组件的函数体中的，像是对数组调用filter、map等方法，像是判断某个组件是否显示等。但是有一部分逻辑如果直接写在函数体中，会影响到组件的渲染，这部分会产生“副作用”的代码，是一定不能直接写在函数体中。

例如，如果直接将修改state的逻辑编写到了组件之中，就会导致组件不断的循环渲染，直至调用次数过多内存溢出。

### 3.2 React.StrictMode

编写React组件时，我们要极力的避免组件中出现那些会产生“副作用”的代码。同时，如果你的React使用了严格模式，也就是在React中使用了`React.StrictMode`标签，那么React会非常“智能”的去检查你的组件中是否写有副作用的代码，当然这个智能是加了引号的。

React并不能自动替你发现副作用，但是它会想办法让它显现出来，从而让你发现它。那么它是怎么让你发现副作用的呢？React的严格模式，在处于开发模式下，会主动的重复调用一些函数，以使副作用显现。所以在处于开发模式且开启了React严格模式时，这些函数会被调用两次：

类组件的的 `constructor`, `render`, 和 `shouldComponentUpdate` 方法
类组件的静态方法 `getDerivedStateFromProps`
函数组件的函数体
参数为函数的`setState`
参数为函数的`useState`, `useMemo`, or `useReducer`

重复的调用会使副作用更容易凸显出来，你可以尝试着在函数组件的函数体中调用一个`console.log`你会发现它会执行两次，如果你的浏览器中安装了React Developer Tools，第二次调用会显示为灰色。

如果你无法通过浏览器正常安装[React Developer Tools](https://my-wp.oss-cn-beijing.aliyuncs.com/wp-content/uploads/2022/05/20220512111133423.zip)可以通过点击这里下载。

### 3.3 Effect 基本使用

在类式组件中，提供了一些声明周期钩子给我们使用，我们可以在组件的特殊时期执行特定的事情，例如 `componentDidMount` ，能够在组件挂载完成后执行一些东西

在函数式组件中也可以实现，它采用的是 `Effect Hook` ，它的语法更加的简单，同时融合了 `componentDidUpdata` 生命周期，极大的方便了我们的开发

`Effect Hook` 可以让你在函数组件中执行副作用操作，专门用来处理那些不能直接写在组件内部的代码。

```js
import React, { useState, useEffect } from ''react'';

function Example() {
  const [count, setCount] = useState(0);

  // 类似于 componentDidMount 和 componentDidUpdate:
  useEffect(() => {
    // 使用这个bom api更新网页标题
    document.title = `You clicked ${count} times`;
  });

  return (
    <div>
      <p>You clicked {count} times</p>
      <button onClick={() => setCount(count + 1)}>
        Click me
      </button>
    </div>
  );
}
```

我们为计数器增加了一个小功能：将 document 的 title 设置为包含了点击次数的消息。

`useEffect()`中的回调函数会在组件每次渲染完毕之后执行，这也是它和写在函数体中代码的最大的不同，函数体中的代码会在组件渲染前执行，而`useEffect()`中的代码是在组件渲染后才执行，这就避免了代码的执行影响到组件渲染。

通过使用这个Hook，我设置了React组件在渲染后所要执行的操作。React会将我们传递的函数保存（我们称这个函数为effect），并且在DOM更新后执行调用它。React会确保effect每次运行时，DOM都已经更新完毕。

> 提示
>
> 如果你熟悉 React class 的生命周期函数，你可以把 `useEffect` Hook 看做 `componentDidMount`，`componentDidUpdate` 和 `componentWillUnmount` 这三个函数的组合。

在 React 组件中有两种常见副作用操作：需要清除的和不需要清除的。我们来更仔细地看一下他们之间的区别。

### 3.2 无需清除的 effect

有时候，我们只想**在 React 更新 DOM 之后运行一些额外的代码。**比如发送网络请求，手动变更 DOM，记录日志，这些都是常见的无需清除的操作。因为我们在执行完这些操作之后，就可以忽略他们了。让我们对比一下使用 class 和 Hook 都是怎么实现这些副作用的。

#### 3.2.1 使用 class 的示例

在 React 的 class 组件中，`render` 函数是不应该有任何副作用的。一般来说，在这里执行操作太早了，我们基本上都希望在 React 更新 DOM 之后才执行我们的操作。

这就是为什么在 React class 中，我们把副作用操作放到 `componentDidMount` 和 `componentDidUpdate` 函数中。回到示例中，这是一个 React 计数器的 class 组件。它在 React 对 DOM 进行操作之后，立即更新了 document 的 title 属性

```js
class Example extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      count: 0
    };
  }

  componentDidMount() {
    document.title = `You clicked ${this.state.count} times`;
  }

  componentDidUpdate() {
    document.title = `You clicked ${this.state.count} times`;
  }

  render() {
    return (
      <div>
        <p>You clicked {this.state.count} times</p>
        <button onClick={() => this.setState({ count: this.state.count + 1 })}>
          Click me
        </button>
      </div>
    );
  }
}
```

注意，**在这个 class 中，我们需要在两个生命周期函数中编写重复的代码。**

这是因为很多情况下，我们希望在组件加载和更新时执行同样的操作。从概念上说，我们希望它在每次渲染之后执行 —— 但 React 的 class 组件没有提供这样的方法。即使我们提取出一个方法，我们还是要在两个地方调用它。

现在让我们来看看如何使用 `useEffect` 执行相同的操作。

#### 3.2.2 使用 Hook 的示例

我们在本章节开始时已经看到了这个示例，但让我们再仔细观察它：

```js
import React, { useState, useEffect } from ''react'';

function Example() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    document.title = `You clicked ${count} times`;
  });

  return (
    <div>
      <p>You clicked {count} times</p>
      <button onClick={() => setCount(count + 1)}>
        Click me
      </button>
    </div>
  );
}
```

**`useEffect` 做了什么？** 通过使用这个 Hook，你可以告诉 React 组件需要在渲染后执行某些操作。React 会保存你传递的函数（我们将它称之为 “effect”），并且在执行 DOM 更新之后调用它。在这个 effect 中，我们设置了 document 的 title 属性，不过我们也可以执行数据获取或调用其他命令式的 API。

**为什么在组件内部调用 `useEffect`？** 将 `useEffect` 放在组件内部让我们可以在 effect 中直接访问 `count` state 变量（或其他 props）。我们不需要特殊的 API 来读取它 —— 它已经保存在函数作用域中。Hook 使用了 JavaScript 的闭包机制，而不用在 JavaScript 已经提供了解决方案的情况下，还引入特定的 React API。

**`useEffect` 会在每次渲染后都执行吗？** 是的，默认情况下，它在第一次渲染之后*和*每次更新之后都会执行。（我们稍后会谈到[如何控制它](https://zh-hans.reactjs.org/docs/hooks-effect.html#tip-optimizing-performance-by-skipping-effects)。）你可能会更容易接受 effect 发生在“渲染之后”这种概念，不用再去考虑“挂载”还是“更新”。React 保证了每次运行 effect 的同时，DOM 都已经更新完毕。

#### 3.2.3 详细说明

现在我们已经对 effect 有了大致了解，下面这些代码应该不难看懂了：

```js
function Example() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    document.title = `You clicked ${count} times`;
  });
}
```

我们声明了 `count` state 变量，并告诉 React 我们需要使用 effect。紧接着传递函数给 `useEffect` Hook。此函数就是我们的 effect。然后使用 `document.title` 浏览器 API 设置 document 的 title。我们可以在 effect 中获取到最新的 `count` 值，因为他在函数的作用域内。当 React 渲染组件时，会保存已使用的 effect，并在更新完 DOM 后执行它。这个过程在每次渲染时都会发生，包括首次渲染。

经验丰富的 JavaScript 开发人员可能会注意到，传递给 `useEffect` 的函数在每次渲染中都会有所不同，这是刻意为之的。事实上这正是我们可以在 effect 中获取最新的 `count` 的值，而不用担心其过期的原因。每次我们重新渲染，都会生成*新的* effect，替换掉之前的。某种意义上讲，effect 更像是渲染结果的一部分 —— 每个 effect “属于”一次特定的渲染。我们将在[本章节后续部分](https://zh-hans.reactjs.org/docs/hooks-effect.html#explanation-why-effects-run-on-each-update)更清楚地了解这样做的意义。

> 提示
>
> 与 `componentDidMount` 或 `componentDidUpdate` 不同，使用 `useEffect` 调度的 effect 不会阻塞浏览器更新屏幕，这让你的应用看起来响应更快。大多数情况下，effect 不需要同步地执行。在个别情况下（例如测量布局），有单独的 [`useLayoutEffect`](https://zh-hans.reactjs.org/docs/hooks-reference.html#uselayouteffect) Hook 供你使用，其 API 与 `useEffect` 相同。

### 3.3 需要清除的 effect

之前，我们研究了如何使用不需要清除的副作用，还有一些副作用是需要清除的。例如**订阅外部数据源**。这种情况下，清除工作是非常重要的，可以防止引起内存泄露！现在让我们来比较一下如何用 Class 和 Hook 来实现。

#### 3.3.1 使用 Class 的示例

在 React class 中，你通常会在 `componentDidMount` 中设置订阅，并在 `componentWillUnmount` 中清除它。例如，假设我们有一个 `ChatAPI` 模块，它允许我们订阅好友的在线状态。以下是我们如何使用 class 订阅和显示该状态：

```js
class FriendStatus extends React.Component {
  constructor(props) {
    super(props);
    this.state = { isOnline: null };
  }

  componentDidMount() {
    ChatAPI.subscribe(
      this.props.friend.id,
      this.handleStatusChange
    );
  }
  componentWillUnmount() {
    ChatAPI.unsubscribe(
      this.props.friend.id,
      this.handleStatusChange
    );
  }
  handleStatusChange = (status) => {
    this.setState({
      isOnline: status.isOnline
    });
  }

  render() {
    if (this.state.isOnline === null) {
      return ''Loading...'';
    }
    return this.state.isOnline ? ''Online'' : ''Offline'';
  }
}
```

你会注意到 `componentDidMount` 和 `componentWillUnmount` 之间相互对应。使用生命周期函数迫使我们拆分这些逻辑代码，即使这两部分代码都作用于相同的副作用。

> 注意
>
> 眼尖的读者可能已经注意到了，这个示例还需要编写 `componentDidUpdate` 方法才能保证完全正确。我们先暂时忽略这一点，本章节中[后续部分](https://zh-hans.reactjs.org/docs/hooks-effect.html#explanation-why-effects-run-on-each-update)会介绍它。

#### 3.3.2 使用 Hook 的示例

如何使用 Hook 编写这个组件。

你可能认为需要单独的 effect 来执行清除操作。但由于添加和删除订阅的代码的紧密性，所以 `useEffect` 的设计是在同一个地方执行。如果你的 effect 返回一个函数，React 将会在下一次effect执行前调用它，我们可以在这个函数中清除掉前一次effect执行所带来的影响。

```js
import React, { useState, useEffect } from ''react'';

function FriendStatus(props) {
  const [isOnline, setIsOnline] = useState(null);

  useEffect(() => {
    function handleStatusChange(status) {
      setIsOnline(status.isOnline);
    }
    ChatAPI.subscribe(props.friend.id, handleStatusChange);
    // Specify how to clean up after this effect:
    return function cleanup() {
      ChatAPI.unsubscribe(props.friend.id, handleStatusChange);
    };
  });

  if (isOnline === null) {
    return ''Loading...'';
  }
  return isOnline ? ''Online'' : ''Offline'';
}
```

**为什么要在 effect 中返回一个函数？** 这是 effect 可选的清除机制。每个 effect 都可以返回一个清除函数。如此可以将添加和移除订阅的逻辑放在一起。它们都属于 effect 的一部分。

**React 何时清除 effect？** React 会在组件卸载的时候执行清除操作。正如之前学到的，effect 在每次渲染的时候都会执行。这就是为什么 React *会*在执行当前 effect 之前对上一个 effect 进行清除。

> 注意
>
> 并不是必须为 effect 中返回的函数命名。这里我们将其命名为 `cleanup` 是为了表明此函数的目的，但其实也可以返回一个箭头函数或者给起一个别的名字。

### 3.4 通过跳过 Effect 进行性能优化

在某些情况下，每次渲染后都执行清理或者执行 effect 可能会导致性能问题。在 class 组件中，我们可以通过在 `componentDidUpdate` 中添加对 `prevProps` 或 `prevState` 的比较逻辑解决：

```js
componentDidUpdate(prevProps, prevState) {
  if (prevState.count !== this.state.count) {
    document.title = `You clicked ${this.state.count} times`;
  }
}
```

这是很常见的需求，所以它被内置到了 `useEffect` 的 Hook API 中。如果某些特定值在两次重渲染之间没有发生变化，你可以通知 React **跳过**对 effect 的调用，只要传递数组作为 `useEffect` 的第二个可选参数即可：

```js
useEffect(() => {
  document.title = `You clicked ${count} times`;
}, [count]); // 仅在 count 更改时更新
```

上面这个示例中，我们传入 `[count]` 作为第二个参数。这个参数是什么作用呢？如果 `count` 的值是 `5`，而且我们的组件重渲染的时候 `count` 还是等于 `5`，React 将对前一次渲染的 `[5]` 和后一次渲染的 `[5]` 进行比较。因为数组中的所有元素都是相等的(`5 === 5`)，React 会跳过这个 effect，这就实现了性能的优化。

当渲染时，如果 `count` 的值更新成了 `6`，React 将会把前一次渲染时的数组 `[5]` 和这次渲染的数组 `[6]` 中的元素进行对比。这次因为 `5 !== 6`，React 就会再次调用 effect。如果数组中有多个元素，即使只有一个元素发生变化，React 也会执行 effect。

对于有清除操作的 effect 同样适用：

```js
useEffect(() => {
  function handleStatusChange(status) {
    setIsOnline(status.isOnline);
  }

  ChatAPI.subscribe(props.friend.id, handleStatusChange);
  return () => {
    ChatAPI.unsubscribe(props.friend.id, handleStatusChange);
  };
}, [props.friend.id]); // 仅在 props.friend.id 发生变化时，重新订阅
```

未来版本，可能会在构建时自动添加第二个参数。

> 注意：
>
> 如果你要使用此优化方式，请确保数组中包含了**所有外部作用域中会随时间变化并且在 effect 中使用的变量**，否则你的代码会引用到先前渲染中的旧变量。参阅文档，了解更多关于[如何处理函数](https://zh-hans.reactjs.org/docs/hooks-faq.html#is-it-safe-to-omit-functions-from-the-list-of-dependencies)以及[数组频繁变化时的措施](https://zh-hans.reactjs.org/docs/hooks-faq.html#what-can-i-do-if-my-effect-dependencies-change-too-often)内容。
>
> 如果想执行只运行一次的 effect（仅在组件挂载和卸载时执行），可以传递一个空数组（`[]`）作为第二个参数。这就告诉 React 你的 effect 不依赖于 props 或 state 中的任何值，所以它永远都不需要重复执行。这并不属于特殊情况 —— 它依然遵循依赖数组的工作方式。
>
> 如果你传入了一个空数组（`[]`），effect 内部的 props 和 state 就会一直拥有其初始值。尽管传入 `[]` 作为第二个参数更接近大家更熟悉的 `componentDidMount` 和 `componentWillUnmount` 思维模式，但我们有[更好的](https://zh-hans.reactjs.org/docs/hooks-faq.html#is-it-safe-to-omit-functions-from-the-list-of-dependencies)[方式](https://zh-hans.reactjs.org/docs/hooks-faq.html#what-can-i-do-if-my-effect-dependencies-change-too-often)来避免过于频繁的重复调用 effect。除此之外，请记得 React 会等待浏览器完成画面渲染之后才会延迟调用 `useEffect`，因此会使得额外操作很方便。
>
> 我们推荐启用 [`eslint-plugin-react-hooks`](https://www.npmjs.com/package/eslint-plugin-react-hooks#installation) 中的 [`exhaustive-deps`](https://github.com/facebook/react/issues/14920) 规则。此规则会在添加错误依赖时发出警告并给出修复建议。

## 4.useRef

```js
const refContainer = useRef(initialValue);
```

`useRef` 返回一个可变的 ref 对象，其 `.current` 属性被初始化为传入的参数（`initialValue`）。返回的 ref 对象在组件的整个生命周期内持续存在。

一个常见的用例便是命令式地访问子组件：

```js
function TextInputWithFocusButton() {
  const inputEl = useRef(null);
  const onButtonClick = () => {
    // `current` 指向已挂载到 DOM 上的文本输入元素
    inputEl.current.focus();
  };
  return (
    <>
      <input ref={inputEl} type="text" />
      <button onClick={onButtonClick}>Focus the input</button>
    </>
  );
}
```

我们要获取元素的真实DOM对象，首先我们需要使用useRef()这个钩子函数获取一个对象，这个对象就是一个容器，React会自动将DOM对象传递到容器中。代码`const divRef = useRef()`就是通过钩子函数在创建这个对象，并将其存储到变量中。

创建对象后，还需要在被获取引用的元素上添加一个ref属性，该属性的值就是刚刚我们所声明的变量，像是这样`ref={divRef}`这句话的意思就是将对象的引用赋值给变量divRef。这两个步骤缺一不可，都处理完了，就可以通过divRef来访问原生DOM对象了。

useRef()返回的是一个普通的JS对象，JS对象中有一个current属性，它指向的便是原生的DOM对象。上例中，如果想访问div的原生DOM对象，只需通过`divRef.current`即可访问，它可以调用DOM对象的各种方法和属性，但还是要再次强调：慎用！

尽量减少在React中操作原生的DOM对象，如果实在非得操作也尽量是那些不会对数据产生影响的操作，像是设置焦点、读取信息等。

`useRef()`所返回的对象就是一个普通的JS对象，所以上例中即使我们不使用钩子函数，仅仅创建一个形如`{current:null}`的对象也是可以的。只是我们自己创建的对象组件每次渲染时都会重新创建一个新的对象，而通过`useRef()`创建的对象可以确保组件每次的重渲染获取到的都是相同的对象。

## 5.useReducer

### 5.1 基本使用

为了解决复杂`State`带来的不便，`React`为我们提供了一个新的使用`State`的方式。`Reducer`横空出世，reduce单词中文意味减少，而reducer我觉得可以翻译为“当你的state的过于复杂时，你就可以使用的可以对state进行整合的工具”。当然这是个玩笑话，个人认为`Reducer`可以翻译为“整合器”，它的作用就是将那些和同一个`state`相关的所有函数都整合到一起，方便在组件中进行调用。

当然工具都有其使用场景，`Reducer`也不例外，它只适用于那些比较复杂的`state`，对于简单的`state`使用`Reducer`只能是徒增烦恼。

```js
const [state, dispatch] = useReducer(reducer, initialArg, init);
```

它的返回值和`useState()`类似，第一个参数是`state`用来读取`state`的值，第二个参数同样是一个函数，不同于`setState()`这个函数我们可以称它是一个“派发器”，通过它可以向`reducer()`发送不同的指令，控制`reducer()`做不同的操作。

它的参数有三个，第三个我们暂且忽略，只看前两个。`reducer()`是一个函数，也是我们所谓的“整合器”。它的返回值会成为新的`state`值。当我们调用`dispatch()`时，`dispatch()`会将消息发送给`reducer()`，`reducer()`可以根据不同的消息对`state`进行不同的处理。`initialArg`就是`state`的初始值，和`useState()`参数一样。

以下是用 `reducer `写的的计数器示例：

```jsx
/*
*   参数：
*       reducer : 整合函数
*           对于我们当前state的所有操作都应该在该函数中定义
*           该函数的返回值，会成为state的新值
*           reducer在执行时，会收到两个参数：
*               state 当前最新的state
*               action 它需要一个对象
*                       在对象中会存储dispatch所发送的指令
*       initialArg : state的初始值，作用和useState()中的值是一样
*   返回值：
*       数组：
*           第一个参数，state 用来获取state的值
*           第二个参数，state 修改的派发器
*                   通过派发器可以发送操作state的命令
*                   具体的修改行为将会由另外一个函数(reducer)执行
* */

// 为了避免reducer会重复创建，通常reducer会定义到组件的外部
function countReducer(state, action) {
  switch (action.type) {
    case ''increment'':
      return {count: state.count + 1};
    case ''decrement'':
      return {count: state.count - 1};
    default:
      throw new Error();
  }
}

function Counter() {
  const [count, countDispatch] = useReducer(countReducer, {count: 0});
    // 这里本来初始值是直接给0的，但是为了countReducer函数中的state写成对象形式

  return (
    <>
      Count: {count.count}
      <button onClick={() => countDispatch({type: ''decrement''})}>-</button>
      <button onClick={() => countDispatch({type: ''increment''})}>+</button>
    </>
  );
}
```

### 5.2 state初始化的两种方式

**指定初始 state**

有两种不同初始化 `useReducer` state 的方式，你可以根据使用场景选择其中的一种。将初始 state 作为第二个参数传入 `useReducer` 是最简单的方法：

```js
const [state, dispatch] = useReducer(
reducer,
{count: 0}  );
```

**惰性初始化**

你可以选择惰性地创建初始 state。为此，需要将 `init` 函数作为 `useReducer` 的第三个参数传入，这样初始 state 将被设置为 `init(initialArg)`。

这么做可以将用于计算 state 的逻辑提取到 reducer 外部，这也为将来对重置 state 的 action 做处理提供了便利：

```jsx
export default function App() {
  return (
    <div>
      <Counter initialCount={0} />
    </div>
  )
}

function countInit(initialCount) {
  return {count: initialCount};
}

function countReducer(state, action) {
  switch (action.type) {
    case ''increment'':
      return {count: state.count + 1};
    case ''decrement'':
      return {count: state.count - 1};
    case ''reset'':
      return countInit(action.payload);
    default:
      throw new Error();
  }
}

function Counter({initialCount}) {
  const [count, countDispatch] = useReducer(countReducer, initialCount, countInit);
  return (
    <>
      Count: {count.count}
      <button
        onClick={() => countDispatch({type: ''reset'', payload: initialCount})}>
        Reset
      </button>
      <button onClick={() => countDispatch({type: ''decrement''})}>-</button>
      <button onClick={() => countDispatch({type: ''increment''})}>+</button>
    </>
  );
}
```

![image-20221030143937094](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031513701.png)

### 5.3 跳过 dispatch

如果 Reducer Hook 的返回值与当前 state 相同，React 将跳过子组件的渲染及副作用的执行。（React 使用 [`Object.is` 比较算法](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/is#Description) 来比较 state。）

> 这里的state如果是个对象，还是会渲染子组件，因为我们返回的是一个新对象，我想应该比较的是地址，如果直接将state返回，子组件是不会重新渲染的

需要注意的是，React 可能仍需要在跳过渲染前再次渲染该组件。不过由于 React 不会对组件树的“深层”节点进行不必要的渲染，所以大可不必担心。如果你在渲染期间执行了高开销的计算，则可以使用 `useMemo` 来进行优化。

## 6.React.memo

### 6.1 基本介绍

> 这是一个高阶组件，用来做性能优化的，这个本来应该是写在`React高级指引`中的，但是这个案例会和后面的`useCallback`联合起来，所以就写在这里了

- React.memo() 是一个高阶组件，如果你的组件在相同 props 的情况下渲染相同的结果，那么你可以通过将其包装在 `React.memo` 中调用，以此通过记忆组件渲染结果的方式来提高组件的性能表现。
  - 它接收另一个组件作为参数，并且会返回一个包装过的新组件
  - 包装过的新组件就会具有缓存功能，这意味着在这种情况下，React 将跳过渲染组件的操作并直接复用最近一次渲染的结果。
  - 包装过后，只有组件的props发生变化，才会触发组件的重新的渲染，否则总是返回缓存中结果。如果函数组件被 `React.memo` 包裹，且其实现中拥有 [`useState`](https://zh-hans.reactjs.org/docs/hooks-state.html)，[`useReducer`](https://zh-hans.reactjs.org/docs/hooks-reference.html#usereducer) 或 [`useContext`](https://zh-hans.reactjs.org/docs/hooks-reference.html#usecontext) 的 Hook，当 state 或 context 发生变化时，它仍会重新渲染。

### 6.2 问题的引出

React组件会在两种情况下发生重新渲染。第一种，当组件自身的state发生变化时。第二种，当组件的父组件重新渲染时。第一种情况下的重新渲染无可厚非，state都变了，组件自然应该重新进行渲染。但是第二种情况似乎并不是总那么的必要。

`App.jsx`

```jsx
import React, { useState } from ''react''

export default function App() {
  console.log(''App渲染'')

  const [count, setCount] = useState(1)

  const clickHandler = () => {
    setCount(prevState => prevState + 1)
  }

  return (
    <div>
      <h2>App -- {count}</h2>
      <button onClick={clickHandler}>增加</button>
      <A />
    </div>
  )
}

function A() {
  console.log(''A渲染'')
  return <div>我是A组件</div>
}
```

在点击增加后，我们发现`App`和`A`都重新渲染了。

当APP组件重新渲染时，A组件也会重新渲染。A组件中没有state，甚至连props都没有设置。换言之，A组件无论如何渲染，每次渲染的结果都是相同的，虽然重渲染并不会应用到真实DOM上，但很显然这种渲染是完全没有必要的。

![image-20221030172720453](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031517896.png)

为了减少像A组件这样组件的渲染，React为我们提供了一个方法`React.memo()`。该方法是一个高阶函数，可以用来根据组件的props对组件进行缓存，当一个组件的父组件发生重新渲染，而子组件的props没有发生变化时，它会直接将缓存中的组件渲染结果返回而不是再次触发子组件的重新渲染，这样一来就大大的降低了子组件重新渲染的次数。

### 6.3 使用React.memo

使用`React.memo`包裹`A组件`

> 这里只是为了演示方便，把所有组件写一个文件，就用这种方式包裹`A组件`,平时单文件组件的时候我们这样使用,`export default React.memo(A)`

```jsx
import React, { useState } from ''react''

export default function App() {
  console.log(''App渲染'')

  const [count, setCount] = useState(1)

  const clickHandler = () => {
    setCount(prevState => prevState + 1)
  }

  return (
    <div>
      <h2>App -- {count}</h2>
      <button onClick={clickHandler}>增加</button>
      <A />
    </div>
  )
}

const A = React.memo(() => {
  console.log(''A渲染'')
  return <div>我是A组件</div>
})
```

修改后的代码中，并没有直接使用A组件，而是在A组件外层套了一层函数`React.memo()`，这样一来，返回的A组件就增加了缓存功能，只有当A组件的props属性发生变化时，才会触发组件的重新渲染。memo只会根据props判断是否需要重新渲染，和state和context无关，state或context发生变化时，组件依然会正常的进行重新渲染

在点击增加后，我们发现只有`App`重新渲染了。

![image-20221030173239606](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031517683.png)

这时我们改下代码

```jsx
export default function App() {
  console.log(''App渲染'')

  const [count, setCount] = useState(1)

  const clickHandler = () => {
    setCount(prevState => prevState + 1)
  }

  // 增加
  const test = count % 4 === 0

  return (
    <div>
      <h2>App -- {count}</h2>
      <button onClick={clickHandler}>增加</button>
  	  {/* 改动 */}
      <A test={test} />
    </div>
  )
}

const A = React.memo(props => {
  console.log(''A渲染'')
  return (
    <div>
      我是A组件
      {/* 增加 */}
      <p>{props.test && ''props.test 为 true''}</p>
    </div>
  )
})
```

这次加了个表达式的结果传给`A`组件，一开始是`false`，只有为`true`的时候，`A`组件才会重新渲染

这时界面是这样的

![image-20221030174105525](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031518873.png)

点击3次后，表达式为`true`，A组件的`props`发生改变，所以重新渲染了。

![image-20221030173754653](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031518241.png)

### 6.4 使用注意

1. 此方法仅作为**[性能优化](https://zh-hans.reactjs.org/docs/optimizing-performance.html)**的方式而存在。但请不要依赖它来“阻止”渲染，因为这会产生 bug。
2. 与 class 组件中 [`shouldComponentUpdate()`](https://zh-hans.reactjs.org/docs/react-component.html#shouldcomponentupdate) 方法不同的是，如果 props 相等，`areEqual` 会返回 `true`；如果 props 不相等，则返回 `false`。这与 `shouldComponentUpdate` 方法的返回值相反。

### 6.5 容易出错的情况

先回到这个案例的初始代码，在这之上进行修改

我们把`App组件`的`clickHandler`方法传递给`A组件`，让`A组件`也能够改变`App组件`的`state`

```jsx
import React, { useState } from ''react''

export default function App() {
  console.log(''App渲染'')

  const [count, setCount] = useState(1)

  const clickHandler = () => {
    setCount(prevState => prevState + 1)
  }

  return (
    <div>
      <h2>App -- {count}</h2>
      <button onClick={clickHandler}>增加</button>
      <A clickHandler={clickHandler} />
    </div>
  )
}

const A = React.memo(props => {
  console.log(''A渲染'')
  return (
    <div>
      我是A组件
      <button onClick={props.clickHandler}>A组件的增加</button>
    </div>
  )
})
```

点击`A组件的增加`,发现`A组件`也重新渲染了

![image-20221030175830062](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031519894.png)

这是因为`App组件`重新渲染的时候，`clickHandler`也重新创建了，这时传递给子组件的`clickHandler`和上一次不一样，所以`react.memo`失效了。

这个问题可以用`useCallback`解决。

## 7.useCallback

### 7.1 基本介绍

```js
const memoizedCallback = useCallback(
  () => {
    doSomething(a, b);
  },
  [a, b],
);
```

把内联回调函数及依赖项数组作为参数传入 `useCallback`，它将返回该回调函数的 memoized 版本，该回调函数仅在某个依赖项改变时才会更新。当你把回调函数传递给经过优化的并使用引用相等性去避免非必要渲染（例如 `shouldComponentUpdate`）的子组件时，它将非常有用。

`useCallback`和`useMemo`设计的初衷是用来做性能优化的。在`Class Component`中考虑以下的场景：

```javascript
class Foo extends Component {
  handleClick() {
    console.log(''Click happened'');
  }
  render() {
    return <Button onClick={() => this.handleClick()}>Click Me</Button>;
  }
}
```

传给 Button 的 onClick 方法每次都是重新创建的，这会导致每次 Foo render 的时候，Button 也跟着 render。优化方法有 2 种，箭头函数和 bind。下面以 bind 为例子：

```javascript
class Foo extends Component {
  constructor(props) {
    super(props);
    this.handleClick = this.handleClick.bind(this);
  }
  handleClick() {
    console.log(''Click happened'');
  }
  render() {
    return <Button onClick={this.handleClick}>Click Me</Button>;
  }
}
```

同样的，`Function Component`也有这个问题：

```javascript
function Foo() {
  const [count, setCount] = useState(0);

  const handleClick() {
    console.log(`Click happened with dependency: ${count}`)
  }
  return <Button onClick={handleClick}>Click Me</Button>;
}
```

而 React 给出的方案是`useCallback` Hook。在依赖不变的情况下 (在我们的例子中是 count )，它会返回相同的引用，避免子组件进行无意义的重复渲染

### 7.2 解决1.5遗留的问题

```javascript
/*
*   useCallback() 这个hook会缓存方法的引用
*       参数：
*           1. 回调函数
*           2. 依赖数组
*               - 当依赖数组中的变量发生变化时，回调函数才会重新创建
*               - 如果不指定依赖数组，回调函数每次都会重新创建
*               - 一定要将回调函数中使用到的所有变量都设置到依赖数组中
*                   除了（setState）
* */
```

我们将`clickHandler`方法改造一下

```js
  const clickHandler = useCallback(() => {
    setCount(prevState => prevState + 1)
  }, [])
```

> 第二个参数一定要加，不然和平常写没有区别
>
> 依赖项`[]`的意思是只有第一次渲染时才会创建，之后都不会重新创建了

点击`A组件的增加`,发现只有`App组件`重新渲染了。因为`clickHandler`没有重新创建，传给子组件的没有变化，所以子组件这次没有重新渲染。

![image-20221030180349406](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031520750.png)

**完整代码**

```jsx
import React, { useState, useCallback } from ''react''

export default function App() {
  console.log(''App渲染'')

  const [count, setCount] = useState(1)

  const clickHandler = useCallback(() => {
    setCount(prevState => prevState + 1)
  }, [])

  return (
    <div>
      <h2>App -- {count}</h2>
      <button onClick={clickHandler}>增加</button>
      <A clickHandler={clickHandler} />
    </div>
  )
}

const A = React.memo(props => {
  console.log(''A渲染'')
  return (
    <div>
      我是A组件
      <button onClick={props.clickHandler}>A组件的增加</button>
    </div>
  )
})
```

### 7.3 第二个参数的使用

继续改造上面的代码

```jsx
import React, { useState, useCallback } from ''react''

export default function App() {
  console.log(''App渲染'')

  const [count, setCount] = useState(1)
  // 增加
  const [num, setNum] = useState(1)

  const clickHandler = useCallback(() => {
    setCount(prevState => prevState + num)
  // 增加
    setNum(prevState => prevState + 1)
  }, [])

  return (
    <div>
      <h2>App -- {count}</h2>
      <button onClick={clickHandler}>增加</button>
      <A clickHandler={clickHandler} />
    </div>
  )
}

const A = React.memo(props => {
  console.log(''A渲染'')
  return (
    <div>
      我是A组件
      <button onClick={props.clickHandler}>A组件的增加</button>
    </div>
  )
})
```

增加了一个`num`，让每一次`count`的增加比上次多1，现在这样写是有问题的。

![image-20221030181249832](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031521623.png)

点击了两次增加后，预期值应该是4，但是显示的是3，是为什么呢？

因为`clickHandler`只在初次渲染的时候创建，当时`num`的值是1，这个函数一直没有重新创建，内部用的`num`一直是1

这时我们可以加一个依赖项

```js
const clickHandler = useCallback(() => {
    setCount(prevState => prevState + num)
    setNum(prevState => prevState + 1)
  }, [num])
```

这样`num`变化了，这个函数也会重新创建。

![image-20221030181534667](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031521174.png)

点击了两次增加后，count变成了预期值4。

## 8.useMemo

useMemo和useCallback十分相似，useCallback用来缓存函数对象，useMemo用来缓存函数的执行结果。在组件中，会有一些函数具有十分的复杂的逻辑，执行速度比较慢。闭了避免这些执行速度慢的函数返回执行，可以通过useMemo来缓存它们的执行结果，像是这样：

```js
const result = useMemo(()=>{
    return 复杂逻辑函数();
},[依赖项])
```

useMemo中的函数会在依赖项发生变化时执行，注意！是执行，这点和useCallback不同，useCallback是创建。执行后返回执行结果，如果依赖项不发生变化，则一直会返回上次的结果，不会再执行函数。这样一来就避免复杂逻辑的重复执行。

### 8.1 问题的引出

`App.jsx`

```jsx
import React, { useMemo, useState } from ''react''

const App = () => {
  const [count, setCount] = useState(1)

  let a = 123
  let b = 456

  function sum(a, b) {
    console.log(''sum执行了'')
    return a + b
  }

  return (
    <div>
      <h1>App</h1>
      <p>sum的结果：{sum(a, b)}</p>
      <h3>{count}</h3>
      <button onClick={() => setCount(prevState => prevState + 1)}>点我</button>
    </div>
  )
}

export default App
```

这是一个计数器案例，但是多添加了一个函数展示结果，这种情况这个函数只需要在一开始调用一次就够了，但是`count`的改变会导致重新渲染模板，这样`sum`函数也会反复执行。

![image-20221107143139632](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031522183.png)

现在这个`sum`函数太简单了，体现不出性能上的问题，我们可以把sum中的逻辑改复杂一点。

```jsx
import React, { useMemo, useState } from ''react''

const App = () => {
  const [count, setCount] = useState(1)

  let a = 123
  let b = 456

  function sum(a, b) {
    console.log(''sum执行了'')
    const begin = +new Date()
    while (true) {
      if (Date.now() - begin > 3000) break
    }
    return a + b
  }
  return (
    <div>
      <h1>App</h1>
      <p>sum的结果：{sum(a, b)}</p>
      <h3>{count}</h3>
      <button onClick={() => setCount(prevState => prevState + 1)}>点我</button>
    </div>
  )
}

export default App
```

增加了一个功能，让这个函数起码3秒才能执行完。

![image-20221107143451560](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031522833.png)

这个时候因为`sum`函数要3秒才能执行完，导致下面数字显示也变慢了3秒。

### 8.2 使用 useMemo 解决上面的问题

`App.jsx`

改写模板中的`sum`方法的调用

```jsx
<p>sum的结果：{useMemo(() => sum(a, b), [])}</p>
```

![image-20221107143946116](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031522711.png)

第一次加载慢是不可避免的，但是这个钩子函数将`sum`函数的返回值缓存起来，这样我们模板重新渲染时就没有再去执行`sum`函数，而是直接使用上一次的返回值。

### 8.3 第二个参数的使用

继续改造上面的代码，把`Sum`单独抽离成一个组件

`Sum.jsx`

```jsx
import React from ''react''

export default function Sum(props) {
  console.log(''Sum执行了'')
  return <span>{props.a + props.b}</span>
}
```

`App.jsx`

添加了一个功能可以变换`a`的值

```jsx
import React, { useMemo, useState } from ''react''
import Sum from ''./Sum''

const App = () => {
  const [count, setCount] = useState(1)

  let a = 123
  let b = 456

  if (count % 2 === 0) a = a + 1

  const result = useMemo(() => <Sum a={a} b={b} />, [])

  return (
    <div>
      <h1>App</h1>
      <p>sum的结果：{result}</p>
      <h3>{count}</h3>
      <button onClick={() => setCount(prevState => prevState + 1)}>点我</button>
    </div>
  )
}

export default App
```

现在有一个问题，如果`Sum`组件接收的值变化了，网页上显示的还是原来的缓存值，这个时候就要利用第二个参数。

![image-20221107145159066](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031523140.png)

`App.jsx`

```jsx
const result = useMemo(() => <Sum a={a} b={b} />, [a])
```

> 这里的意思和以前是一样的，如果`a`的值变化了，将会重新计算。

![image-20221107145403725](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031523111.png)

## 9.React.forwardRef

> 这是一个高阶组件，用来做性能优化的，这个本来应该是写在`React高级指引`中的，但是这个案例会和后面的`useImperativeHandle`联合起来，所以就写在这里了

`React.forwardRef` 会创建一个React组件，这个组件能够将其接受的 [ref](https://zh-hans.reactjs.org/docs/refs-and-the-dom.html) 属性转发到其组件树下的另一个组件中。这种技术并不常见，但在以下两种场景中特别有用：

- [转发 refs 到 DOM 组件](https://zh-hans.reactjs.org/docs/forwarding-refs.html#forwarding-refs-to-dom-components)
- [在高阶组件中转发 refs](https://zh-hans.reactjs.org/docs/forwarding-refs.html#forwarding-refs-in-higher-order-components)

`React.forwardRef` 接受渲染函数作为参数。React 将使用 `props` 和 `ref` 作为参数来调用此函数。此函数应返回 React 节点。

```jsx
import React, { useRef } from ''react''

const Child = React.forwardRef((props, ref) => {
  return (
    <>
      <h2>这是Child组件</h2>
      <input type="text" ref={ref} />
    </>
  )
})

export default function App() {
  const childRef = useRef(null)
  console.log(childRef)
  return (
    <div>
      <h2>这是App组件</h2>
      <Child ref={childRef} />
    </div>
  )
}
```

在上述的示例中，React 会将 `<Child ref={childRef}>` 元素的 `ref` 作为第二个参数传递给 `React.forwardRef` 函数中的渲染函数。该渲染函数会将 `ref` 传递给 `<input ref={ref}>` 元素。

因此，当 React 附加了 ref 属性之后，`ref.current` 将直接指向 `<input>` DOM 元素实例。

![image-20221107150428406](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031524251.png)

我们改造`App`组件

```jsx
export default function App() {
  const childRef = useRef(null)

  childRef.current.value = ''App组件设置的''

  return (
    <div>
      <h2>这是App组件</h2>
      <Child ref={childRef} />
    </div>
  )
}
```

![image-20221107150535398](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031524027.png)

我们可以直接在`App`组件操作`Child`组件的内容，但是这样并不好，我们希望`Child`组件的内容只由`Child`组件自己去操作，所以引出了`useImperativeHandle`

## 10.useImperativeHandle

```js
useImperativeHandle(ref, createHandle, [deps])
```

`useImperativeHandle` 可以让你在使用 `ref` 时自定义暴露给父组件的实例值。在大多数情况下，应当避免使用 ref 这样的命令式代码。`useImperativeHandle` 应当与 [`forwardRef`](https://zh-hans.reactjs.org/docs/react-api.html#reactforwardref) 一起使用：

`App.jsx`

```jsx
import React, { useRef, useEffect, useImperativeHandle } from ''react''

const Child = React.forwardRef((props, ref) => {
  const inputRef = useRef(null)

  const changeInputValue = value => (inputRef.current.value = value)

  // useImperativeHandle 可以用来指定ref返回的值
  useImperativeHandle(ref, () => ({
    changeInputValue,
  }))

  return (
    <>
      <h2>这是Child组件</h2>
      <input type="text" ref={inputRef} />
    </>
  )
})

export default function App() {
  const childRef = useRef(null)

  useEffect(() => {
    console.log(childRef)
  }, [])

  return (
    <div>
      <h2>这是App组件</h2>
      <button onClick={() => childRef.current.changeInputValue(''App组件修改的'')}>点击改变</button>
      <Child ref={childRef} />
    </div>
  )
}
```

我们来看看`childRef`的输出是什么

![image-20221107151926890](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031525546.png)

可以发现我们把子组件的`changeInputValue`暴露出去了。

![image-20221107152122394](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031525597.png)

点击按钮发现也是可以正常使用的。', 'https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg@master/blog/coverImage/4fcfd028-b95c-44b5-aaa5-a771a6a23ffb.png', 1, 0, 0, '2026-03-03 15:32:12', '2026-03-03 16:55:40')
ON CONFLICT DO NOTHING;

INSERT INTO "articles" ("id", "user_id", "category_id", "title", "summary", "content", "cover_image", "view_count", "favorite_count", "comment_count", "created_at", "updated_at") VALUES
  (6, 1, 1, 'redux基本介绍和使用', '本文清晰讲解 Redux 的核心概念、工作流程、基础用法与实战步骤，帮助前端开发者理解全局状态管理，实现 React 项目中数据的统一、可预测维护。', '## 引言

我们现在开始学习了 Redux ，在我们之前写的案例当中，我们对于状态的管理，都是通过 state 来实现的，比如，我们在给兄弟组件传递数据时，需要先将数据传递给父组件，再由父组件转发 给它的子组件。这个过程十分的复杂，后来我们又学习了**消息的发布订阅**，我们通过 **pubsub** 库，实现了消息的转发，直接将数据发布，由兄弟组件订阅，实现了兄弟组件间的数据传递。但是，随着我们的需求不断地提升，我们需要进行更加复杂的数据传递，更多层次的数据交换。**因此我们为何不可以将所有的数据交给一个中转站，这个中转站独立于所有的组件之外，由这个中转站来进行数据的分发，这样不管哪个组件需要数据，我们都可以很轻易的给他派发。**

而有这么一个库就可以帮助我们来实现，那就是 Redux ，它可以帮助我们实现集中式状态管理

## 1.简介

> [Redux – 李立超 | lilichao.com](https://www.lilichao.com/index.php/2022/05/22/redux/)
>
> 李立超老师的解释

A Predictable State Container for JS Apps是Redux官方对于Redux的描述，这句话可以这样翻译“一个专为JS应用设计的可预期的状态容器”，简单来说Redux是一个可预测的状态容器，什么玩意？这几个字单独拿出来都认识，连到一起后怎么就不像人话了？别急，我们一点一点看。

### 1.1 状态（State）

state直译过来就是状态，使用React这么久了，对于state我们已经是非常的熟悉了。state不过就是一个变量，一个用来记录（组件）状态的变量。组件可以根据不同的状态值切换为不同的显示，比如，用户登录和没登录看到页面应该是不同的，那么用户的登录与否就应该是一个状态。再比如，数据加载与否，显示的界面也应该不同，那么数据本身就是一个状态。换句话说，状态控制了页面的如何显示。

但是需要注意的是，状态并不是React中或其他类似框架中独有的。所有的编程语言，都有状态，所有的编程语言都会根据不同的状态去执行不同的逻辑，这是一定的。所以状态是什么，状态就是一个变量，用以记录程序执行的情况。

### 1.2 容器（Container）

容器当然是用来装东西的，状态容器即用来存储状态的容器。状态多了，自然需要一个东西来存储，但是容器的功能却不是仅仅能存储状态，它实则是一个状态的管理器，除了存储状态外，它还可以用来对state进行查询、修改等所有操作。（编程语言中容器几乎都是这个意思，其作用无非就是对某个东西进行增删改查）

### 1.3 可预测（Predictable）

可预测指我们在对state进行各种操作时，其结果是一定的。即以相同的顺序对state执行相同的操作会得到相同的结果。简单来说，Redux中对状态所有的操作都封装到了容器内部，外部只能通过调用容器提供的方法来操作state，而不能直接修改state。这就意味着外部对state的操作都被容器所限制，对state的操作都在容器的掌控之中，也就是可预测。

总的来说，**Redux是一个稳定、安全的状态管理器**。

## 2.为什么是Redux？

问：不对啊？React中不是已经有state了吗？为什么还要整出一个Redux来作为状态管理器呢？

答：state应付简单值还可以，如果值比较复杂的话并不是很方便。

问：复杂值可以用useReducer嘛！

答：的确可以啊！但无论是state还是useReducer，state在传递起来还是不方便，自上至下一层一层的传递并不方便啊！

问：那不是还有context吗？

答：的确使用context可以解决state的传递的问题，但依然是简单的数据尚可，如果数据结构过于复杂会使得context变得异常的庞大，不方便维护。

Redux可以理解为是reducer和context的结合体，使用Redux即可管理复杂的state，又可以在不同的组件间方便的共享传递state。当然，Redux主要使用场景依然是大型应用，大型应用中状态比较复杂，如果只是使用reducer和context，开发起来并不是那么的便利，此时一个有一个功能强大的状态管理器就变得尤为的重要。

## 3.什么情况使用 Redux

首先，我们先明晰 `Redux` 的作用 ，实现集中式状态管理。

`Redux` 适用于多交互、多数据源的场景。简单理解就是**复杂**

从组件角度去考虑的话，当我们有以下的应用场景时，我们可以尝试采用 `Redux` 来实现

1. 某个组件的状态需要共享时
2. 一个组件需要改变其他组件的状态时
3. 一个组件需要改变全局的状态时

除此之外，还有很多情况都需要使用 Redux 来实现

![image-20221030202337038](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031533699.png)

如上图所示，`redux` 通过将所有的 `state` 集中到组件顶部，能够灵活的将所有 `state` 各取所需地分发给所有的组件。

`redux` 的三大原则：

- 整个应用的 `state` 都被存储在一棵 `object tree` 中，并且 `object tree` 只存在于唯一的 `store` 中（这并不意味使用 `redux` 就需要将所有的 `state` 存到 `redux` 上，组件还是可以维护自身的 `state` ）。
- `state` 是只读的。`state` 的变化，会导致视图（`view`）的变化。用户接触不到 `state`，只能接触到视图，唯一改变 `state` 的方式则是在视图中触发`action`。`action`是一个用于描述已发生事件的普通对象。
- 使用 `reducers` 来执行 `state` 的更新。 `reducers` 是一个纯函数，它接受 `action` 和当前 `state` 作为参数，通过计算返回一个新的 `state` ，从而实现视图的更新。

## 4.Redux 的工作流程

![image-20221030202728807](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031534208.png)

如上图所示，`redux` 的工作流程大致如下：

- 首先，用户在视图中通过 `store.dispatch` 方法发出 `action`。
- 然后，`store` 自动调用 `reducers`，并且传入两个参数：当前 `state` 和收到的 `action`。`reducers` 会返回新的 `state` 。
- 最后，当`store` 监听到 `state` 的变化，就会调用监听函数，触发视图的重新渲染。

## 5.Redux API

### 5.1 store

- `store` 就是保存数据的地方，整个应用只能有一个 `store`。
- `redux` 提供 `createStore` 这个函数，用来创建一个 `store` 以存放整个应用的 `state`：

```js
import { createStore } from ''redux'';
const store = createStore(reducer, [preloadedState], enhancer);
```

createStore用来创建一个Redux中的容器对象，它需要三个参数：`reducer`、`preloadedState`、`enhancer`。

- `reducer`是一个函数，是state操作的整合函数，每次修改state时都会触发该函数，它的返回值会成为新的state。

- `preloadedState`就是state的初始值，可以在这里指定也可以在reducer中指定。

- `enhancer`增强函数用来对state的功能进行扩展，暂时先不理它。

### 5.2 state

- `store` 对象包含所有数据。如果想得到某个时点的数据，就要对 `store` 生成快照。这种时点的数据集合，就叫做 `state`。
- 如果要获取当前时刻的 `state`，可以通过 `store.getState()` 方法拿到：

```js
import { createStore } from ''redux'';
const store = createStore(reducer, [preloadedState], enhancer);

const state = store.getState();
```

### 5.3 action

- `state` 的变化，会导致视图的变化。但是，用户接触不到 `state`，只能接触到视图。所以，`state` 的变化必须是由视图发起的。
- `action` 就是视图发出的通知，通知`store`此时的 `state` 应该要发生变化了。
- `action` 是一个对象。其中的 `type` 属性是必须的，表示 `action` 的名称。其他属性可以自由设置，社区有一个规范可以参考：

```js
const action = {
  type: ''ADD_TODO'',
  payload: ''Learn Redux'' // 可选属性
};
```

上面代码定义了一个名称为 `ADD_TODO` 的 `action`，它携带的数据信息是 `Learn Redux`。

### 5.4 Action Creator

- `view` 要发送多少种消息，就会有多少种 `action`，如果都手写，会很麻烦。
- 可以定义一个函数来生成 `action`，这个函数就称作 `Action Creator`，如下面代码中的 `addTodo` 函数：

```js
const ADD_TODO = ''添加 TODO'';

function addTodo(text) {
  return {
    type: ADD_TODO,
    text
  }
}

const action = addTodo(''Learn Redux'');
```

- `redux-actions` 是一个实用的库，让编写 `redux` 状态管理变得简单起来。该库提供了 `createAction` 方法用于创建动作创建器：

```javascript
import { createAction } from "redux-actions"

export const INCREMENT = ''INCREMENT''
export const increment = createAction(INCREMENT)
```

- 上边代码定义一个动作 `INCREMENT`, 然后通过 `createAction`

  创建了对应 `Action Creator`：

  - 调用 `increment()` 时就会返回 `{ type: ''INCREMENT'' }`
  - 调用`increment(10)`返回 `{ type: ''INCREMENT'', payload: 10 }`

### 5.5 store.dispatch()

- `store.dispatch()` 是视图发出 `action` 的唯一方法，该方法接受一个 `action` 对象作为参数：

```js
import { createStore } from ''redux'';
const store = createStore(reducer, [preloadedState], enhancer);

store.dispatch({
  type: ''ADD_TODO'',
  payload: ''Learn Redux''
});
```

- 结合 `Action Creator`，这段代码可以改写如下：

```js
import { createStore } from ''redux'';
import { createAction } from "redux-actions"
const store = createStore(reducer, [preloadedState], enhancer);

const ADD_TODO = ''ADD_TODO'';
const add_todo = createAction(''ADD_TODO''); // 创建 Action Creator

store.dispatch(add_todo(''Learn Redux''));
```

### 5.6 reducer

- `store` 收到 `action` 以后，必须给出一个新的 `state`，这样视图才会进行更新。`state` 的计算（更新）过程则是通过 `reducer` 实现。
- `reducer` 是一个函数，它接受 `action` 和当前 `state` 作为参数，返回一个新的 `state`：

```javascript
const reducer = function (state, action) {
  // ...
  return new_state;
};
```

- 为了实现调用 `store.dispatch` 方法时自动执行 `reducer` 函数，需要在创建 `store` 时将将 `reducer` 传入 `createStore` 方法：

```javascript
import { createStore } from ''redux'';
const reducer = function (state, action) {
  // ...
  return new_state;
};
const store = createStore(reducer);
```

- 上面代码中，`createStore` 方法接受 `reducer` 作为参数，生成一个新的 `store`。以后每当视图使用 `store.dispatch` 发送给 `store` 一个新的 `action`，就会自动调用 `reducer`函数，得到更新的 `state`。
- `redux-actions` 提供了 `handleActions` 方法用于处理多个 `action`：

```javascript
// 使用方法：
// handleActions(reducerMap, defaultState)

import { handleActions } from ''redux-actions'';
const initialState = {
  counter: 0
};

const reducer = handleActions(
  {
    INCREMENT: (state, action) => ({
      counter: state.counter + action.payload
    }),
    DECREMENT: (state, action) => ({
      counter: state.counter - action.payload
    })
  },
  initialState,
);
```

## 6.在网页中直接使用

我们先来在网页中使用以下Redux，在网页中使用Redux就像使用jQuery似的，直接在网页中引入Redux的库文件即可：

```js
<script src="https://unpkg.com/redux@4.2.0/dist/redux.js"></script>
```

网页中我们实现一个简单的计数器功能，页面长成这样：

![image-20221030210318059](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031534075.png)

```html
<button id="btn01">减少</button>
<span id="counter">1</span>
<button id="btn02">增加</button>
```

我们要实现的功能很简单，点击减少数字变小，点击增加数字变大。如果用传统的DOM编写，可以创建一个变量用以记录数量，点击不同的按钮对变量做不同的修改并设置到span之中，代码像是这样：

不使用Redux：

```js
const btn01 = document.getElementById(''btn01'');
const btn02 = document.getElementById(''btn02'');
const counterSpan = document.getElementById(''counter'');

let count = 1;

btn01.addEventListener(''click'', ()=>{
   count--;
   counterSpan.innerText = count;
});

btn02.addEventListener(''click'', ()=>{
   count++;
   counterSpan.innerText = count;
});
```

上述代码中count就是一个状态，只是这个状态没有专门的管理器，它的所有操作都在事件的响应函数中进行处理，这种状态就是不可预测的状态，因为在任何的函数中都可以对这个状态进行修改，没有任何安全限制。

使用Redux:

Redux是一个状态容器，所以使用Redux必须先创建容器对象，它的所有操作都是通过容器对象来进行的

```js
Redux.createStore(reducer, [preloadedState], [enhancer])
```

三个参数中，只有reducer是必须的，来看一个Reducer的示例：

```js
const countReducer = (state = {count:0}, action) => {
    switch (action.type){
        case ''ADD'':
            return {count:state.count+1};
        case ''SUB'':
            return {count:state.count-1};
        default:
            return state
    }
};
```

`state = {count:0}`这是在指定state的默认值，如果不指定，第一次调用时state的值会是undefined。也可以将该值指定为createStore()的第二个参数。action是一个普通对象，用来存储操作信息。

将reducer传递进createStore后，我们会得到一个store对象：

```js
const store = Redux.createStore(countReducer);
```

store对象创建后，对state的所有操作都需要通过它来进行：

读取state：

```js
store.getState()
```

修改state：

```js
store.dispatch({type:''ADD''})
```

dipatch用来触发state的操作，可以将其理解为是想reducer发送任务的工具。它需要一个对象作为参数，这个对象将会成为reducer的第二个参数action，需要将操作信息设置到对象中传递给reducer。action中最重要的属性是type，type用来识别对state的不同的操作，上例中’ADD’表示增加操作，’SUB’表示减少的操作。

除了这些方法外，store还拥有一个subscribe方法，这个方法用来订阅state变化的信息。该方法需要一个回调函数作为参数，当store中存储的state发生变化时，回调函数会自动调用，我们可以在回调函数中定义state发生变化时所要触发的操作：

```js
store.subscribe(()=>{
    // store中state发生变化时触发
    console.log(''state变化了'')
    console.log(store.getState())
    spanRef.current.innerText = store.getState().count
});
```

如此一来，刚刚的代码被修改成了这个样子：

修改后的代码相较于第一个版本要复杂一些，同时也解决了之前代码中存在的一些问题：

1. 前一个版本的代码state就是一个变量，可以任意被修改。state不可预测，容易被修改为错误的值。新代码中使用了Redux，Redux中的对state的所有操作都封装到了reducer函数中，可以限制state的修改使state可预测，有效的避免了错误的state值。
2. 前一个版本的代码，每次点击按钮修改state，就要手动的修改counterSpan的innerText，非常麻烦，这样一来我们如果再添加新的功能，依然不能忘记对其进行修改。新代码中，counterSpan的修改是在store.subscribe()的回调函数中进行的，state每次发生变化其值就会随之变化，不需要再手动修改。换句话说，state和DOM元素通过Redux绑定到了一起。

通过上例也不难看出，Redux中最最核心的东西就是这个store，只要拿到了这个store对象就相当于拿到了Redux中存储的数据。在加上Redux的核心思想中有一条叫做“单一数据源”，也就是所有的state都会存储到一课对象树中，并且这个对象树会存储到一个store中。所以到了React中，组件只需获取到store即可获取到Redux中存储的所有state。

## 7.React-Redux 基本使用

### 7.1 引言

在前面我们学习了 Redux ，我们在写案例的时候，也发现了它存在着一些问题，例如组件无法状态无法公用，每一个状态组件都需要通过订阅来监视，状态更新会影响到全部组件更新，面对着这些问题，React 官方在 redux 基础上提出了 React-Redux 库

在前面的案例中，我们如果把 store 直接写在了 React 应用的顶层 props 中，各个子组件，就能访问到顶层 props

```js
<顶层组件 store={store}>
  <App />
</顶层组件/>
```

这就类似于 React-Redux

### 7.2 开始使用 React-Redux

当我们需要在React中使用Redux时，我们除了需要引入Redux核心库外，还需要引入react-redux库，以使React和redux适配，可以通过npm或yarn安装：

```bash
npm install -S redux react-redux
```

接下来我们尝试在Redux，添加一些复杂的state，比如一个学生的信息：

```js
{name:''孙悟空'', age:18, gender:''男'', address:''花果山''}
```

创建reducer：

```jsx
const reducer = (state = {
    name: ''孙悟空'',
    age: 18,
    gender: ''男'',
    address: ''花果山''
}, action) => {
    switch (action.type) {
        case ''SET_NAME'':
            return {
                ...state,
                name: action.payload
            };
        case ''SET_AGE'':
            return {
                ...state,
                age: action.payload
            };
        case ''SET_ADDRESS'':
            return {
                ...state,
                address: action.payload
            };
        case ''SET_GENDER'':
            return {
                ...state,
                gender: action.payload
            };
        default :
            return state
    }

};
```

reducer的编写和之前的案例并没有本质的区别，只是这次的数据和操作方法变得复杂了一些。以SET_NAME为例，当需要修改name属性时，dispatch需要传递一个有两个属性的action，action的type应该是字符串”SET_NAME”，payload应该是要修改的新名字，比如要将名字修改为猪八戒，则dispatch需要传递这样一个对象`{type:''SET_NAME'',payload:''猪八戒''}`。

创建store：

```js
const store = createStore(reducer);
```

创建store和前例并无差异，传递reducer进行构建即可。

### 7.3 设置 provider

由于我们的状态可能会被很多组件使用，所以 React-Redux 给我们提供了一个 Provider 组件，可以全局注入 redux 中的 store ，只需要把 Provider 注册在根部组件即可

例如，当以下组件都需要使用 store 时，我们需要这么做，但是这样徒增了工作量，很不便利

```js
<Count store={store}/>
{/* 示例 */}
<Demo1 store={store}/>
<Demo2 store={store}/>
<Demo3 store={store}/>
<Demo4 store={store}/>
<Demo5 store={store}/>
```

我们可以这么做：在 src 目录下的 `main.jsx` 文件中，引入 `Provider` ，直接用 `Provider` 标签包裹 `App` 组件，将 `store` 写在 `Provider` 中即可

```jsx
ReactDOM.createRoot(document.getElementById(''root'')).render(
  <Provider store={store}>
    <App />
  </Provider>
)
```

### 7.4 操作数据

访问数据：

```js
const stu = useSelector(state => state);
```

react-redux还为我们提供一个钩子函数useSelector，用于获取Redux中存储的数据，它需要一个回调函数作为参数，回调函数的第一个参数就是当前的state，回调函数的返回值，会作为useSelector的返回值返回，所以`state => state`表示直接将整个state作为返回值返回。现在就可以通过stu来读取state中的数据了：

```js
<p>
    {stu.name} -- {stu.age} -- {stu.gender} -- {stu.address}
</p>
```

操作数据：

```js
const dispatch = useDispatch();
```

useDispatch同样是react-redux提供的钩子函数，用来获取redux的派发器，对state的所有操作都需要通过派发器来进行。

通过派发器修改state：

```js
dispatch({type:''SET_NAME'', payload:''猪八戒''})
dispatch({type:''SET_AGE'', payload:28})
dispatch({type:''SET_GENDER'', payload:''女''})
dispatch({type:''SET_ADDRESS'', payload:''高老庄''})
```

完整代码：

```jsx
import ReactDOM from ''react-dom/client'';
import {Provider, useDispatch, useSelector} from "react-redux";
import {createStore} from "redux";

const reducer = (state = {
    name: ''孙悟空'',
    age: 18,
    gender: ''男'',
    address: ''花果山''
}, action) => {
    switch (action.type) {
        case ''SET_NAME'':
            return {
                ...state,
                name: action.payload
            };
        case ''SET_AGE'':
            return {
                ...state,
                age: action.payload
            };
        case ''SET_ADDRESS'':
            return {
                ...state,
                address: action.payload
            };
        case ''SET_GENDER'':
            return {
                ...state,
                gender: action.payload
            };
        default :
            return state
    }

};

const store = createStore(reducer);

const App = () =>{
    const stu = useSelector(state => state);
    const dispatch = useDispatch();
    return  <div>
        <p>
            {stu.name} -- {stu.age} -- {stu.gender} -- {stu.address}
        </p>
        <div>
            <button onClick={()=>{dispatch({type:''SET_NAME'', payload:''猪八戒''})}}>改name</button>
            <button onClick={()=>{dispatch({type:''SET_AGE'', payload:28})}}>改age</button>
            <button onClick={()=>{dispatch({type:''SET_GENDER'', payload:''女''})}}>改gender</button>
            <button onClick={()=>{dispatch({type:''SET_ADDRESS'', payload:''高老庄''})}}>改address</button>
        </div>
  </div>
};

ReactDOM.createRoot(document.getElementById(''root'')).render(
  <Provider store={store}>
    <App />
  </Provider>
)
```

## 8.复杂的State

上例中的数据结构已经变得复杂，但是距离真实项目还有一定的差距。因为Redux的核心思想是所有的state都应该存储到同一个仓库中，所以只有一个学生数据确实显得有点单薄，现在将数据变得复杂一些，出来学生数据外，还增加了一个学校的信息，于是state的结构变成了这样：

```js
{
    stu:{
        name: ''孙悟空'',
        age: 18,
        gender: ''男'',
        address: ''花果山''
    },
    school:{
        name:''花果山一小'',
        address:''花果山大街1号''
    }
}
```

数据结构变得复杂了，我们需要对代码进行修改，首先看reducer：

```js
const reducer = (state = {
    stu: {
        name: ''孙悟空'',
        age: 18,
        gender: ''男'',
        address: ''花果山''
    },
    school: {
        name: ''花果山一小'',
        address: ''花果山大街1号''
    }

}, action) => {
    switch (action.type) {
        case ''SET_NAME'':
            return {
                ...state,
                stu: {
                    ...state.stu,
                    name: action.payload
                }
            };
        case ''SET_AGE'':
            return {
                ...state,
                stu: {
                    ...state.stu,
                    age: action.payload
                }
            };
        case ''SET_ADDRESS'':
            return {
                ...state,
                stu: {
                    ...state.stu,
                    address: action.payload
                }
            };
        case ''SET_GENDER'':
            return {
                ...state,
                stu: {
                    ...state.stu,
                    gender: action.payload
                }
            };
        case ''SET_SCHOOL_NAME'':
            return {
                ...state,
                school: {
                    ...state.school,
                    name:action.payload
                }
            };
        case ''SET_SCHOOL_ADDRESS'':
            return {
                ...state,
                school: {
                    ...state.school,
                    address: action.payload
                }
            }
        default :
            return state;
    }

};
```

数据层次变多了，我们在操作数据时也变得复杂了，比如修改name的逻辑变成了这样：

```js
case ''SET_NAME'':
    return {
         ...state,
        stu: {
            ...state.stu,
            name: action.payloadjs
    }
};
```

同时数据加载的逻辑也要修改，之前我们是将整个state返回，现在我们需要根据不同情况获取state，比如获取学生信息要这么写：

```js
const stu = useSelector(state => state.stu);
```

获取学校信息：

```js
const school = useSelector(state => state.school);
```

完整代码：

`store/stuReducer.js`

```js
const stuReducer = (
  state = {
    name: ''孙悟空'',
    age: 18,
    gender: ''男'',
    address: ''花果山'',
  },
  action,
) => {
  switch (action.type) {
    case ''SET_NAME'':
      return {
        ...state,
        name: action.payload,
      }
    case ''SET_AGE'':
      return {
        ...state,
        age: action.payload,
      }
    case ''SET_ADDRESS'':
      return {
        ...state,
        address: action.payload,
      }
    case ''SET_GENDER'':
      return {
        ...state,
        gender: action.payload,
      }
    default:
      return state
  }
}

export default stuReducer
```

`store/index.js`

```js
import { createStore } from ''redux''
import stuReducer from ''./stuReducer.js''

const store = createStore(stuReducer)

export default store
```

`main.js`

```js
import React from ''react''
import ReactDOM from ''react-dom/client''
import App from ''./App''
import { Provider } from ''react-redux''
import store from ''./store''

ReactDOM.createRoot(document.getElementById(''root'')).render(
  <Provider store={store}>
    <App />
  </Provider>,
)
```

`App.jsx`

```jsx
import React from ''react''
import { useDispatch, useSelector } from ''react-redux''

export default function App() {
  const stu = useSelector(state => state)
  const dispatch = useDispatch()
  return (
    <div>
      <p>
        {stu.name} -- {stu.age} -- {stu.gender} -- {stu.address}
      </p>
      <div>
        <button
          onClick={() => {
            dispatch({ type: ''SET_NAME'', payload: ''猪八戒'' })
          }}
        >
          改name
        </button>
        <button
          onClick={() => {
            dispatch({ type: ''SET_AGE'', payload: 28 })
          }}
        >
          改age
        </button>
        <button
          onClick={() => {
            dispatch({ type: ''SET_GENDER'', payload: ''女'' })
          }}
        >
          改gender
        </button>
        <button
          onClick={() => {
            dispatch({ type: ''SET_ADDRESS'', payload: ''高老庄'' })
          }}
        >
          改address
        </button>
      </div>
    </div>
  )
}
```

麻烦确实是麻烦了一些，但是还好功能实现了。

## 9.多个Reducer

上边的案例的写法存在一个非常严重的问题！将所有的代码都写到一个reducer中，会使得这个reducer变得无比庞大，现在只有学生和学校两个信息。如果数据在多一些，操作方法也会随之增多，reducer会越来越庞大变得难以维护。

Redux中是允许我们创建多个reducer的，所以上例中的reducer我们可以根据它的数据和功能进行拆分，拆分为两个reducer，像是这样：

```js
const stuReducer = (state = {
    name: ''孙悟空'',
    age: 18,
    gender: ''男'',
    address: ''花果山''
}, action) => {
    switch (action.type) {
        case ''SET_NAME'':
            return {
                ...state,
                name: action.payload
            };
        case ''SET_AGE'':
            return {
                ...state,
                age: action.payload
            };
        case ''SET_ADDRESS'':
            return {
                ...state,
                address: action.payload
            };
        case ''SET_GENDER'':
            return {
                ...state,
                gender: action.payload
            };
        default :
            return state;
    }

};

const schoolReducer = (state = {

    name: ''花果山一小'',
    address: ''花果山大街1号''

}, action) => {
    switch (action.type) {
        case ''SET_SCHOOL_NAME'':
            return {
                ...state,
                name: action.payload
            };
        case ''SET_SCHOOL_ADDRESS'':
            return {
                ...state,
                address: action.payload
            };
        default :
            return state;
    }

};
```

修改后reducer被拆分为了stuReducer和schoolReducer，拆分后在编写每个reducer时，只需要考虑当前的state数据，不再需要对无关的数据进行复制等操作，简化了reducer的编写。于此同时将不同的功能编写到了不同的reducer中，降低了代码间的耦合，方便对代码进行维护。

拆分后，还需要使用Redux为我们提供的函数combineReducer将多个reducer进行合并，合并后才能传递进createStore来创建store。

```js
const reducer = combineReducers({
    stu:stuReducer,
    school:schoolReducer
});

const store = createStore(reducer);
```

combineReducer需要一个对象作为参数，对象的属性名可以根据需要指定，比如我们有两种数据stu和school，属性名就命名为stu和school，stu指向stuReducer，school指向schoolReducer。读取数据时，直接通过state.stu读取学生数据，通过state.school读取学校数据

完整代码：

`store/reducers.js`

```js
export const stuReducer = (
  state = {
    name: ''孙悟空'',
    age: 18,
    gender: ''男'',
    address: ''花果山'',
  },
  action,
) => {
  switch (action.type) {
    case ''SET_NAME'':
      return {
        ...state,
        name: action.payload,
      }
    case ''SET_AGE'':
      return {
        ...state,
        age: action.payload,
      }
    case ''SET_ADDRESS'':
      return {
        ...state,
        address: action.payload,
      }
    case ''SET_GENDER'':
      return {
        ...state,
        gender: action.payload,
      }
    default:
      return state
  }
}

export const schoolReducer = (
  state = {
    name: ''花果山一小'',
    address: ''花果山大街1号'',
  },
  action,
) => {
  switch (action.type) {
    case ''SET_SCHOOL_NAME'':
      return {
        ...state,
        name: action.payload,
      }
    case ''SET_SCHOOL_ADDRESS'':
      return {
        ...state,
        address: action.payload,
      }
    default:
      return state
  }
}

```

`store/index.js`

```js
import { createStore, combineReducers } from ''redux''
import { stuReducer, schoolReducer } from ''./reduces.js''

const reducer = combineReducers({
  stu: stuReducer,
  school: schoolReducer,
})

const store = createStore(reducer)

export default store
```

`main.js`

和`8.复杂的State`的一样

`App.jsx`

```jsx
import React from ''react''
import { useDispatch, useSelector } from ''react-redux''

export default function App() {
  const stu = useSelector(state => state.stu)
  const school = useSelector(state => state.school)
  const dispatch = useDispatch()

  return (
    <div>
      <p>
        {stu.name} -- {stu.age} -- {stu.gender} -- {stu.address}
      </p>
      <div>
        <button
          onClick={() => {
            dispatch({ type: ''SET_NAME'', payload: ''猪八戒'' })
          }}
        >
          改name
        </button>
        <button
          onClick={() => {
            dispatch({ type: ''SET_AGE'', payload: 28 })
          }}
        >
          改age
        </button>
        <button
          onClick={() => {
            dispatch({ type: ''SET_GENDER'', payload: ''女'' })
          }}
        >
          改gender
        </button>
        <button
          onClick={() => {
            dispatch({ type: ''SET_ADDRESS'', payload: ''高老庄'' })
          }}
        >
          改address
        </button>
      </div>

      <hr />

      <p>
        {school.name} -- {school.address}
      </p>
      <div>
        <button
          onClick={() => {
            dispatch({ type: ''SET_SCHOOL_NAME'', payload: ''高老庄小学'' })
          }}
        >
          改学校name
        </button>
        <button
          onClick={() => {
            dispatch({ type: ''SET_SCHOOL_ADDRESS'', payload: ''高老庄中心大街15号'' })
          }}
        >
          改学校address
        </button>
      </div>
    </div>
  )
}
```

## 10.总结

![数据流更新动画](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031536875.gif)

Redux 确实有许多新的术语和概念需要记住。提醒一下，这是我们刚刚介绍的内容：

- Redux 是一个管理全局应用状态的库
  - Redux 通常与 React-Redux 库一起使用，把 Redux 和 React 集成在一起
  - Redux Toolkit 是编写 Redux 逻辑的推荐方式
- Redux 使用 "单向数据流"
  - State 描述了应用程序在某个时间点的状态，视图基于该 state 渲染
  - 当应用程序中发生某些事情时：
    - 视图 dispatch 一个 action
    - store 调用 reducer，随后根据发生的事情来更新 state
    - store 将 state 发生了变化的情况通知 UI
  - 视图基于新 state 重新渲染
- Redux 有这几种类型的代码
  - _Action_ 是有 `type` 字段的纯对象，描述发生了什么
  - _Reducer_ 是纯函数，基于先前的 state 和 action 来计算新的 state
  - 每当 dispatch 一个 action 后，_store_ 就会调用 root reducer', 'https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg@master/blog/coverImage/5cc5a32e-9d84-45d9-82be-d9da8c42d3cd.png', 5, 0, 0, '2026-03-03 15:39:35', '2026-03-03 16:55:37')
ON CONFLICT DO NOTHING;

INSERT INTO "articles" ("id", "user_id", "category_id", "title", "summary", "content", "cover_image", "view_count", "favorite_count", "comment_count", "created_at", "updated_at") VALUES
  (7, 1, 1, 'Vue生命周期', '本文系统讲解 Vue 从创建、挂载、更新到销毁的完整生命周期钩子函数，结合执行时机与实战场景，帮助开发者掌握在合适阶段操作数据与 DOM 的正确方法。', '## 1.生命周期

**vue2**

![image-202603031544144](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031544144.png)

**vue3**

![lifecycle_2](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031546563.png)

- Vue3.0中可以继续使用Vue2.x中的生命周期钩子，但有有两个被更名：
  - `beforeDestroy`改名为 `beforeUnmount`
  - `destroyed`改名为 `unmounted`
- Vue3.0也提供了 Composition API 形式的生命周期钩子，与Vue2.x中钩子对应关系如下：
  - `beforeCreate`===>`setup()`
  - `created`=======>`setup()`
    在setup比beforeCreate还先执行
  - `beforeMount` ===>`onBeforeMount`
  - `mounted`=======>`onMounted`
  - `beforeUpdate`===>`onBeforeUpdate`
  - `updated` =======>`onUpdated`
  - `beforeUnmount` ==>`onBeforeUnmount`
  - `unmounted` =====>`onUnmounted`

> 关于两个销毁生命周期，可以在组件实例上用v-if打成

> 所有罗列在下面的 API 都应该在组件的 `setup()` 阶段被同步调用。相关细节请看[指南 - 生命周期钩子](https://staging-cn.vuejs.org/guide/essentials/lifecycle.html)。

#### 1.1 onBeforeMount[#](https://staging-cn.vuejs.org/api/composition-api-lifecycle.html#onbeforemount)

注册一个钩子，在组件被挂载之前被调用。

- **类型**

  ```tsx
  function onBeforeMount(callback: () => void): void
  ```

- **详细信息**

  当这个钩子被调用时，组件已经完成了其响应式状态的设置，但还没有创建 DOM 节点。它即将首次执行 DOM 渲染过程。

  **这个钩子在服务器端渲染期间不会被调用。**

#### 1.2 onMounted[#](https://staging-cn.vuejs.org/api/composition-api-lifecycle.html#onmounted)

注册一个回调函数，在组件挂载完成后执行。

- **类型**

  ```js
  function onMounted(callback: () => void): void
  ```

- **详细信息**

  组件在以下情况下被视为已挂载：

  - 其所有同步子组件都已经被挂载 (不包含异步组件或 `<Suspense>` 树内的组件)。
  - 其自身的 DOM 树已经创建完成并插入了父容器中。注意仅当根容器在文档中时，才可以保证组件 DOM 树也在文档中。

  这个钩子通常用于执行需要访问组件所渲染的 DOM 树相关的副作用，或是在[服务端渲染应用](https://staging-cn.vuejs.org/guide/scaling-up/ssr.html)中用于确保 DOM 相关代码仅在客户端执行。

  **这个钩子在服务器端渲染期间不会被调用。**

- **示例**

  通过模板引用访问一个元素：

  ```vue
  <script setup>
  import { ref, onMounted } from ''vue''

  const el = ref()

  onMounted(() => {
    el.value // <div>
  })
  </script>

  <template>
    <div ref="el"></div>
  </template>
  ```

#### 1.3 onBeforeUpdate[#](https://staging-cn.vuejs.org/api/composition-api-lifecycle.html#onbeforeupdate)

注册一个钩子，在组件即将因为响应式状态变更而更新其 DOM 树之前调用。

- **类型**

  ```tsx
  function onBeforeUpdate(callback: () => void): void
  ```

- **详细信息**

  这个钩子可以用来在 Vue 更新 DOM 之前访问 DOM 状态。在这个钩子中更改状态也是安全的。

  **这个钩子在服务器端渲染期间不会被调用。**

#### 1.4 onUpdated[#](https://staging-cn.vuejs.org/api/composition-api-lifecycle.html#onupdated)

注册一个回调函数，在组件因为响应式状态变更而更新其 DOM 树之后调用。

- **类型**

  ```js
  function onUpdated(callback: () => void): void
  ```

- **详细信息**

  父组件的更新钩子将在其子组件的更新钩子之后调用。

  这个钩子会在组件的任意 DOM 更新后被调用，这些更新可能是由不同的状态变更导致的。如果你需要在某个特定的状态更改后访问更新后的 DOM，请使用 [nextTick()](https://staging-cn.vuejs.org/api/general.html#nexttick) 作为替代。

  **这个钩子在服务器端渲染期间不会被调用。**

  警告

  不要在 updated 钩子中更改组件的状态，这可能会导致无限的更新循环！

- **示例**

  访问更新后的 DOM

  ```vue
  <script setup>
  import { ref, onUpdated } from ''vue''

  const count = ref(0)

  onUpdated(() => {
    // 文本内容应该与当前的 `count.value` 一致
    console.log(document.getElementById(''count'').textContent)
  })
  </script>

  <template>
    <button id="count" @click="count++">{{ count }}</button>
  </template>
  ```

#### 1.5 onBeforeUnmount[#](https://staging-cn.vuejs.org/api/composition-api-lifecycle.html#onbeforeunmount)

注册一个钩子，在组件实例被卸载之前调用。

- **类型**

  ```js
  function onBeforeUnmount(callback: () => void): void
  ```

- **详细信息**

  当这个钩子被调用时，组件实例依然还保有全部的功能。

  **这个钩子在服务器端渲染期间不会被调用。**

#### 1.6 onUnmounted[#](https://staging-cn.vuejs.org/api/composition-api-lifecycle.html#onunmounted)

注册一个回调函数，在组件实例被卸载之后调用。

- **类型**

  ```js
  function onUnmounted(callback: () => void): void
  ```

- **详细信息**

  一个组件在以下情况下被视为已卸载：

  - 其所有子组件都已经被卸载。
  - 所有相关的响应式作用 (渲染作用以及 `setup()` 时创建的计算属性和侦听器) 都已经停止。

  可以在这个钩子中手动清理一些副作用，例如计时器、DOM 事件监听器或者与服务器的连接。

  **这个钩子在服务器端渲染期间不会被调用。**

- **示例**

  ```vue
  <script setup>
  import { onMounted, onUnmounted } from ''vue''

  let intervalId
  onMounted(() => {
    intervalId = setInterval(() => {
      // ...
    })
  })

  onUnmounted(() => clearInterval(intervalId))
  </script>
  ```

#### 1.7 onErrorCaptured[#](https://staging-cn.vuejs.org/api/composition-api-lifecycle.html#onerrorcaptured)

注册一个钩子，在捕获了后代组件传递的错误时调用。

- **类型**

  ```typescript
  function onErrorCaptured(callback: ErrorCapturedHook): void

  type ErrorCapturedHook = (
    err: unknown,
    instance: ComponentPublicInstance | null,
    info: string
  ) => boolean | void
  ```

- **详细信息**

  错误可以从以下几个来源中捕获：

  - 组件渲染
  - 事件处理器
  - 生命周期钩子
  - `setup()` 函数
  - 侦听器
  - 自定义指令钩子
  - 过渡钩子

  这个钩子带有三个实参：错误对象、触发该错误的组件实例，以及一个说明错误来源类型的信息字符串。

  你可以在 `errorCaptured()` 中更改组件状态来为用户显示一个错误状态。注意不要让错误状态再次渲染导致本次错误的内容，否则组件会陷入无限循环。

  这个钩子可以通过返回 `false` 来阻止错误继续向上传递。请看下方的传递细节介绍。

  **错误传递规则**

  - 默认情况下，所有的错误都会被发送到应用级的 [`app.config.errorHandler`](https://staging-cn.vuejs.org/api/application.html#app-config-errorhandler) (前提是这个函数已经定义)，这样这些错误都能在一个统一的地方报告给分析服务。
  - 如果组件的继承链或组件链上存在多个 `errorCaptured` 钩子，对于同一个错误，这些钩子会被按从底至上的顺序一一调用。这个过程被称为“向上传递”，类似于原生 DOM 事件的冒泡机制。
  - 如果 `errorCaptured` 钩子本身抛出了一个错误，那么这个错误和原来捕获到的错误都将被发送到 `app.config.errorHandler`。
  - `errorCaptured` 钩子可以通过返回 `false` 来阻止错误继续向上传递。即表示“这个错误已经被处理了，应当被忽略”，它将阻止其他的 `errorCaptured` 钩子或 `app.config.errorHandler` 因这个错误而被调用。

#### 1.8 onActivated[#](https://staging-cn.vuejs.org/api/composition-api-lifecycle.html#onactivated)

注册一个回调函数，若组件实例是 [``](https://staging-cn.vuejs.org/api/built-in-components.html#keepalive) 缓存树的一部分，当组件被插入到 DOM 中时调用。

**这个钩子在服务器端渲染期间不会被调用。**

- **类型**

  ```typescript
  function onActivated(callback: () => void): void
  ```

- **参考**：[指南 - 缓存实例的生命周期](https://staging-cn.vuejs.org/guide/built-ins/keep-alive.html#lifecycle-of-cached-instance)

#### 1.9 onDeactivated[#](https://staging-cn.vuejs.org/api/composition-api-lifecycle.html#ondeactivated)

注册一个回调函数，若组件实例是 [`KeepAlive`](https://staging-cn.vuejs.org/api/built-in-components.html#keepalive) 缓存树的一部分，当组件从 DOM 中被移除时调用。

**这个钩子在服务器端渲染期间不会被调用。**

- **类型**

  ```typescript
  function onDeactivated(callback: () => void): void
  ```

- **参考**：[Guide - 缓存实例的生命周期](https://staging-cn.vuejs.org/guide/built-ins/keep-alive.html#lifecycle-of-cached-instance)

#### 1.10 汇总

- this的数据：除了`beforeCreate`，其他12个生命周期的 this 都能获得组件实例对应初始化完成的内容。
- `beforeUpdate()` 永远只在所有父子组件的 `mounted() `之后才会触发！
- 例子里的生命周期根据功能进行了划分，生命周期的顺序都标了数字！
- setup() 调用时间，与调用时间相关功能的讲解。onMounted之类的生命周期函数必须同步调用！onXxxxx()就不讲解了，在对应的选项API生命周期名的函数之前执行。

```vue
<template lang="">
  <keep-alive>
    <edit></edit>
  </keep-alive>
  <div>
    这是登陆页面{{username}}{{password}}
  </div>
  <button @click=''$router.back()''>返回</button>
  <button @click=''changePass()''>changePass</button>
</template>
<script lang="ts">
import edit from ''@/components/edit.vue''
import { defineComponent,onMounted,getCurrentInstance } from ''vue''
export default defineComponent({
  name:''login'',
  props:[''ceshi''],
  data(){
    return{
      username:''author'',
      password:''123456''
    }
  },
  components:{edit},
  methods: {
    changePass(){
      this.password = ''奇蛋物语''
    },
  },
  setup(props,context){
    // 在创建组件实例时，在初始 prop 解析之后立即调用 setup。在生命周期方面，它是在 beforeCreate 钩子之前调用的。
    //! 在 setup 中你应该避免使用 this，因为它不会找到组件实例。setup 的调用发生在 data property、computed property 或 methods 被解析之前，所以它们无法在 setup 中被获取。
    let vuePrototype = getCurrentInstance().appContext.config.globalProperties

    let componentInstance = getCurrentInstance().proxy // 初始组件实例对象，但其实没什么用！
    console.log(componentInstance.$props,componentInstance.$nextTick); //! 在setup中只能访问到实例方法、实例property的内容！以及实例对象原型链上的内容。
    onMounted(()=>{console.log(''在setup内注册生命周期必须在setup内同步调用'')})
    console.log(''0 setup'');// 写0是代表 setup 不算生命周期，讲解setup对理解生命周期也有好处就写出来了。
  },
  beforeCreate(){
    // 在实例初始化之后同步调用。但此时还未初始化完成！！
    // 在实例 `进行数据侦听和事件/侦听器的配置` 之前同步调用。
    //! 该生命周期的 this 只能获取到组件实例初始化完成前的内容！
    //> 简单点说：只能拿到实例方法、实例property的内容！以及实例对象原型链上的内容。
    console.log(
      this.username, // undefined，组件未实例化完成，所以拿不到！！
      this.$props, // 若父组件有传，则有数据
      ''1 beforeCreate''
    )
  },
  created(){console.log(this,''2 created'')},
  beforeMount(){
    console.log(this,''3 beforeMount'')
  },
  renderTracked({ key, target, type }){
    // 组件template引用了响应式数据，则会触发renderTracked生命周期，并告诉你模板`跟踪了/引用了`哪些响应式数据。
    //! 仅限本地开发环境生效的生命周期
    console.log({ key, target, type },''4 renderTracked'') // 只需要关注这3个，总共只有4个属性，另外一个是默认的副作用函数
  },
  mounted(){
     // 在mounted里修改组件响应式数据，则会触发数据变更的组件生命周期
     // 也就是说：在 mounted 生命周期前对响应式数据进行`同步修改`，是不会触发数据变更的组件生命周期
    console.log(this,''5 mounted'')
    this.changePass()
  },
  activated(){console.log(this,''7 activated'')},

  // 组件响应式数据变更时触发的生命周期，从组件 mounted 生命周期开始，有响应式数据变更操作，则会执行。
  renderTriggered(){console.log(this,''6 renderTriggered'')}, //! 仅限本地开发环境生效的生命周期
  beforeUpdate(){console.log(this,''8 beforeUpdate'')},
  updated(){console.log(this,''9 updated'')},

  // 销毁组件 或 组件缓存失活时触发，若这2个状态同时有，则按照下列 10 11 12的顺序触发！！
  beforeUnmount(){console.log(this,''10 beforeUnmount'')}, // 在`销毁当前组件前`触发
  deactivated(){console.log(this,''11 deactivated'')},
  unmounted(){console.log(this,''12 unmounted'')}, // 当前组件销毁时，在其他激活的组件mounted生命周期前，才会触发当前销毁组件的unmounted

  errorCaptured(err, instance, info){
    // 捕获来自后代组件的错误时被调用。（ 注意是当前的组件所有后代组件！ ）
    // 此钩子会收到三个参数：错误对象、发生错误的组件实例以及一个包含错误来源信息的字符串。
    console.log(err, instance, info,''errorCaptured'')
    // 此钩子可以返回 false 以阻止该错误继续向上传播。
    return false // 如果我在main.ts里对 vue实例 设置了 `app.config.errorHandler=()=>{}`，此处return false则不会触发errorHandler
  },
})
</script>
```

![image-20220810151058920](https://i0.hdslb.com/bfs/album/4340559e58a583cfd85261172419363f64de712b.png)

父组件的前4个声明周期执行完后，开始执行子组件的前7个生命周期，执行完毕后，再接着开始执行父组件的mounted()生命周期。

## 2.模板引用

虽然 Vue 的声明性渲染模型为你抽象了大部分对 DOM 的直接操作，但在某些情况下，我们仍然需要直接访问底层 DOM 元素。要实现这一点，我们可以使用特殊的 `ref` attribute：

```vue
<input ref="input">
```

`ref` 是一个特殊的 attribute，和 `v-for` 章节中提到的 `key` 类似。它允许我们在一个特定的 DOM 元素或子组件实例被挂载后，获得对它的直接引用。这可能很有用，比如说在组件挂载时将焦点设置到一个 input 元素上，或在一个元素上初始化一个第三方库。

### 2.1 访问模板引用

为了通过组合式 API 获得该模板 ref，我们需要声明一个同名的 ref：

```vue
<template>
  <input ref="input" />
</template>

<script setup>
import { ref, onMounted } from ''vue''

// 声明一个 ref 来存放该元素的引用
// 必须和模板 ref 同名
const input = ref(null)

onMounted(() => {
  input.value.focus()
})
</script>
```

如果不使用 `<script setup>`，需确保从 `setup()` 返回 ref：

```vue
<template>
  <input ref="input" />
</template>

<script>
import Demo from ''./components/Demo.vue'';
import { onMounted, ref } from ''vue'';
export default {
  components: { Demo },
  name: ''App'',
  setup() {
	// 声明一个 ref 来存放该元素的引用
	// 必须和模板 ref 同名
	const input = ref(null)

    onMounted(() => {
      input.value.focus()
    })
     return {
         input
     }
  },
};
</script>

```

注意，你只可以**在组件挂载后**才能访问 ref。如果你想在模板中的表达式上访问 `input`，在初次渲染时会是 `null`。这是因为在初次渲染前这个元素还压根不存在呢！

### 2.2`v-for` 中的模板引用[#](https://staging-cn.vuejs.org/guide/essentials/template-refs.html#refs-inside-v-for)

> 需要 v3.2.25 及以上版本

当在 `v-for` 中使用模板引用时，对应的 ref 中包含的值是一个数组，它将在元素被挂载后包含对应整个列表的所有元素：

```vue
<script setup>
import { ref, onMounted } from ''vue''

const list = ref([1, 2, 3])

const itemRefs = ref([])

onMounted(() => {
  alert(itemRefs.value.map(i => i.textContent))
})
</script>

<template>
  <ul>
    <li v-for="item in list" ref="itemRefs">
      {{ item }}
    </li>
  </ul>
</template>
```

[在演练场中尝试一下](https://sfc.vuejs.org/#eyJBcHAudnVlIjoiPHNjcmlwdCBzZXR1cD5cbmltcG9ydCB7IHJlZiwgb25Nb3VudGVkIH0gZnJvbSAndnVlJ1xuXG5jb25zdCBsaXN0ID0gcmVmKFsxLCAyLCAzXSlcblxuY29uc3QgaXRlbVJlZnMgPSByZWYoW10pXG5cbm9uTW91bnRlZCgoKSA9PiB7XG4gIGFsZXJ0KGl0ZW1SZWZzLnZhbHVlLm1hcChpID0+IGkudGV4dENvbnRlbnQpKVxufSlcbjwvc2NyaXB0PlxuXG48dGVtcGxhdGU+XG4gIDx1bD5cbiAgICA8bGkgdi1mb3I9XCJpdGVtIGluIGxpc3RcIiByZWY9XCJpdGVtUmVmc1wiPlxuICAgICAge3sgaXRlbSB9fVxuICAgIDwvbGk+XG4gIDwvdWw+XG48L3RlbXBsYXRlPiIsImltcG9ydC1tYXAuanNvbiI6IntcbiAgXCJpbXBvcnRzXCI6IHtcbiAgICBcInZ1ZVwiOiBcImh0dHBzOi8vc2ZjLnZ1ZWpzLm9yZy92dWUucnVudGltZS5lc20tYnJvd3Nlci5qc1wiXG4gIH1cbn0ifQ==)

应该注意的是，ref 数组**并不**保证与源数组相同的顺序。

### 2.3 函数模板引用

除了使用字符串值作名字，`ref` attribute 还可以绑定为一个函数，会在每次组件更新时都被调用。该函数会收到元素引用作为其第一个参数：

```vue
<!--  当动态绑定时，我们可以将 ref 定义为回调函数，显式地传递元素或组件实例 -->
<script setup>
import { ref, onMounted } from ''vue'';
const inputRef = ref(null);

onMounted(() => {
  console.log(inputRef.value);
  inputRef.value.focus();
});
</script>

<template>
  <input
    :ref="
      el => {
        inputRef = el;
      } /* 将 el 赋值给一个数据属性或 ref 变量 */
    "
  />
</template>

```

注意我们这里需要使用动态的 `:ref` 绑定才能够传入一个函数。当绑定的元素被卸载时，函数也会被调用一次，此时的 `el` 参数会是 `null`。你当然也可以绑定一个组件方法而不是内联函数。

**配置`v-for`**

```vue
<script setup>
import { ref, onMounted, reactive } from ''vue'';
const list = reactive([1, 2, 3]);
const divs = ref([]);

onMounted(() => {
  console.log(divs.value);
});
</script>

<template>
  <div
    v-for="(item, i) in list"
    :ref="
      el => {
        if (el) divs[i] = el;
      }
    "
  >
    {{ item }}
  </div>
</template>
```

### 2.4 组件上的 ref

模板引用也可以被用在一个子组件上。这种情况下引用中获得的值的是组件实例：

```vue
<script setup>
import { ref, onMounted } from ''vue'';
import Child from ''./components/Child.vue'';

const child = ref(null);

onMounted(() => {
  // child.value 是 <Child /> 组件的实例
  console.log(child.value);
});
</script>

<template>
  <Child ref="child" />
</template>
```

如果一个子组件使用的是选项式 API 或没有使用 `<script setup>`，被引用的组件实例和该子组件的 `this` 完全一致，这意味着父组件对子组件的每一个属性和方法都有完全的访问权。这使得在父组件和子组件之间创建紧密耦合的实现细节变得很容易，当然也因此，应该只在绝对需要时才使用组件引用。大多数情况下，你应该首先使用标准的 props 和 emit 接口来实现父子组件交互。

有一个例外的情况，使用了 `<script setup>` 的组件是**默认私有**的：一个父组件无法访问到一个使用了 `<script setup>` 的子组件中的任何东西，除非子组件在其中通过 `defineExpose` 宏显式暴露：

```vue
<template>
  <input type="text" />
</template>

<script>
export default {
  name: ''Child'',
};
</script>

<script setup>
const data = [1, 2, 3];
const data2 = {
  name: ''ds'',
};
defineExpose([data, data2]);
</script>

```

当父组件通过模板引用获取到了该组件的实例时，得到的实例类型为 `{ a: number, b: number }` (ref 都会自动解包，和一般的实例一样)。

TypeScript 用户请参考：[为组件的模板引用标注类型](https://staging-cn.vuejs.org/guide/typescript/composition-api.html#typing-component-template-refs)

### 2.5 defineExpose详解

vue3新特性，如果是options api类型的组件，不声明 `expose` 时，默认暴露当前组件实例的全部内容，声明了 `expose` 选项， expose 数组内标记的才会暴露。（`expose:[]`则什么都不暴露，注意这个问题。也可以利用这个特性提高组件使用的规范。）

```js
export default defineComponent({
  expose:[''nameA'',...],// 可以 expose 当前实例的任何内容
  methods:{
    nameA(){}
  }
})
```

`<script setup>` setup语法糖的情况下，默认是封闭的，需要获取当前组件里的内容的话，必须显式expose出去

```javascript
<script lang=''ts'' setup>
import {ref} from ''vue'';
let refData = ref(''data'')
defineExpose({
  refData,
})
</script>
```

TS类型：

```typescript
import { ref,Ref } from "vue";
//> defineExpose
interface exFace {
  ex1:Ref<string>,
  ex2?:number
}
let ex1 = ref(''1'')
let exObj:exFace = {
  ex1,
}
// 源码类型: const defineExpose: (exposed?: Record<string, any>) => void
defineExpose(exObj)
```', 'https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg@master/blog/coverImage/f634fe7e-8053-4994-9f5a-8a13f529140a.png', 4, 1, 0, '2026-03-03 15:51:52', '2026-03-03 16:56:04')
ON CONFLICT DO NOTHING;

INSERT INTO "articles" ("id", "user_id", "category_id", "title", "summary", "content", "cover_image", "view_count", "favorite_count", "comment_count", "created_at", "updated_at") VALUES
  (8, 1, 2, 'nodejs内置模块（上）', '本文作为 Node.js 内置模块系列上篇，系统介绍 Node.js 模块分类，详解 http、https 网络服务模块及 req/res 对象用法，讲解 URL 接口、URLSearchParams 对象的现代使用方式，并对比介绍 qs 模块，助力开发者快速掌握 Node.js 基础网络与 URL', '## 1.nodejs 的官方API文档

- Node.js 的API文档（英文）： https://nodejs.org/docs/latest-v8.x/api/index.html
- Node.js 的API文档（中文）：http://nodejs.cn/api/

关于 Node.js 的内置模块和常见API，可以看官方文档。

查阅文档时，稳定指数如下：

- 红色：废弃。
- 橙色：实验。表示当前版本可用，其他版本不确定。也许不向下兼容，建议不要在生产环境中使用该特性。
- 绿色：稳定。与 npm 生态系统的兼容性是最高的优先级。

## 2.nodejs 中模块的分类

Node.js 应用由模块组成，采用 CommonJS 模块规范。Node.js中的模块分为三种：

- 内置模块
- 第三方模块
- 自定义模块

下面简单介绍一下。

### 2.1 内置模块

```js
const process = require(''process'');
const path = require(''path'');

console.log(process.version);
console.log(path.resolve(''../''));
```

require方法用于加载模块。

常见的内置模块包括：

- FS：文件系统模块
- path：路径模块
- OS：操作系统相关
- net：网络相关
- http
- ...

你可能会有疑问：Node.js 这么牛吗？还能直接和操作系统做交互？

带着这个疑问，我们不妨简单看看 Node.js 的源码，以 os 模块举例：

- 打开os模块的源码：https://github.com/nodejs/node/blob/master/lib/os.js，翻到最底部，找到 `cpus`这个方法
- 进而找到 `getCPUs()`
- internalBinding(''os'')：通过 internalBinding 可以调用系统底层的方法。internalBinding 主要是 JS 虚拟机在做的事情。
- `internalBinding(''os'')` 的实现，在 https://github.com/nodejs/node/blob/master/src/node_os.cc 里，里面都是 C++ 的代码。比如有一个`getCPUs`方法。

现在你知道了，JS本身是没有能力获取底层系统资源的，这一切都是 JS虚拟机在和底层做交互，然后通过 JS 的表现形式，暴露给应用层。

另外，还有很多库，是直接使用C/++编写的，通过编译之后，再提供给 JS 应用层调用，或者直接提供给 Node.js层使用。

**所有的编程语言底层都会回归C/C++**，甚至是汇编语言。

### 2.2 require 加载第三方包的机制

```js
const express = require(''express'');
```

require 加载第三方包的机制：

（1）第三方包安装好后，这个包一般会存放在当前项目的 node_modules 文件夹中。我们找到这个包的 package.json 文件，并且找到里面的main属性对应的入口模块，这个入口模块就是这个包的入口文件。

（2）如果第三方包中没有找到package.json文件，或者package.json文件中没有main属性，则默认加载第三方包中的index.js文件。

（3）如果在 node_modules 文件夹中没有找到这个包，或者以上所有情况都没有找到，则会向上一级父级目录下查找node_modules文件夹，查找规则如上一致。

（4）如果一直找到该模块的磁盘根路径都没有找到，则会报错：can not find module xxx。

### 2.3 自定义模块（module）

每个文件就是一个模块，有自己的作用域。在一个文件里面定义的变量、函数、类，都是私有的，对其他文件不可见。

举例：

```js
var example = require(''./example.js'');
console.log(example.x); // 5
console.log(example.addX(1)); // 6
```

## 3.网络服务 http

### 3.1 http模块概览

大多数nodejs开发者都是冲着开发web server的目的选择了nodejs。正如官网所展示的，借助http模块，可以几行代码就搞定一个超迷你的web server。

在nodejs中，`http`可以说是最核心的模块，同时也是比较复杂的一个模块。上手很简单，但一旦深入学习，不少初学者就会觉得头疼，不知从何入手。

本文先从一个简单的例子出发，引出`http`模块最核心的四个实例。看完本文，应该就能够对http模块有个整体的认识。

### 3.2 一个简单的例子

在下面的例子中，我们创建了1个web服务器、1个http客户端

- 服务器server：接收来自客户端的请求，并将客户端请求的地址返回给客户端。
- 客户端client：向服务器发起请求，并将服务器返回的内容打印到控制台。

代码如下所示，只有几行，但包含了不少信息量。下一小节会进行简单介绍。

```js
var http = require(''http'');

// http server 例子
var server = http.createServer(function(serverReq, serverRes){
    var url = serverReq.url;
    serverRes.end( ''您访问的地址是：'' + url );
});

server.listen(3000);

// http client 例子
var client = http.get(''http://127.0.0.1:3000'', function(clientRes){
    clientRes.pipe(process.stdout);
});
```

### 3.3 例子解释

在上面这个简单的例子里，涉及了4个实例。大部分时候，serverReq、serverRes 才是主角。

- server：http.Server实例，用来提供服务，处理客户端的请求。
- client：http.ClientReques实例，用来向服务端发起请求。
- serverReq/clientRes：其实都是 http.IncomingMessage实例。serverReq 用来获取客户端请求的相关信息，如request header；而clientRes用来获取服务端返回的相关信息，比如response header。
- serverRes：http.ServerResponse实例

### 3.4 关于http.IncomingMessage、http.ServerResponse

先讲下 http.ServerResponse 实例。作用很明确，服务端通过http.ServerResponse 实例，来个请求方发送数据。包括发送响应表头，发送响应主体等。

接下来是 http.IncomingMessage 实例，由于在 server、client 都出现了，初学者难免有点迷茫。它的作用是

在server端：获取请求发送方的信息，比如请求方法、路径、传递的数据等。 在client端：获取 server 端发送过来的信息，比如请求方法、路径、传递的数据等。

http.IncomingMessage实例 有三个属性需要注意：method、statusCode、statusMessage。

- method：只在 server 端的实例有（也就是 serverReq.method）
- statusCode/statusMessage：只在 client 端 的实例有（也就是 clientRes.method）

## 4.网络服务 http res

### 4.1 概览

http模块四剑客之一的`res`，应该都不陌生了。一个web服务程序，接受到来自客户端的http请求后，向客户端返回正确的响应内容，这就是`res`的职责。

返回的内容包括：状态代码/状态描述信息、响应头部、响应主体。下文会举几个简单的例子。

```js
var http = require(''http'');
var server = http.createServer(function(req, res){
    res.end(''ok'');
});
server.listen(3000);
```

### 4.2 例子

在下面的例子中，我们同时设置了 状态代码/状态描述信息、响应头部、响应主体，就是这么简单。

```js
var http = require(''http'');

// 设置状态码、状态描述信息、响应主体
var server = http.createServer(function(req, res){
    res.writeHead(200, ''ok'', {
        ''Content-Type'': ''text/plain''
    });
    res.end(''hello'');
});

server.listen(3000);
```

### 4.3 设置状态代码、状态描述信息

`res`提供了 res.writeHead()、res.statusCode/res.statusMessage 来实现这个目的。

举例，如果想要设置 200/ok ，可以

```js
res.writeHead(200, ''ok'');
```

也可以

```js
res.statusCode = 200;
res.statusMessage = ''ok'';
```

两者差不多，差异点在于

1. res.writeHead() 可以提供额外的功能，比如设置响应头部。
2. 当响应头部发送出去后，res.statusCode/res.statusMessage 会被设置成已发送出去的 状态代码/状态描述信息。

### 4.4 设置响应头部

`res`提供了 res.writeHead()、response.setHeader() 来实现响应头部的设置。

举例，比如想把 `Content-Type` 设置为 `text-plain`，那么可以

```js
// 方法一
res.writeHead(200, ''ok'', {
    ''Content-Type'': ''text-plain''
});

// 方法二
res.setHeader(''Content-Type'', ''text-plain'');
```

两者的差异点在哪里呢？

1. res.writeHead() 不单单是设置header。
2. 已经通过 res.setHeader() 设置了header，当通过 res.writeHead() 设置同名header，res.writeHead() 的设置会覆盖之前的设置。

关于第2点差异，这里举个例子。下面代码，最终的 `Content-Type` 为 `text/plain`。

```js
var http = require(''http'');

var server = http.createServer(function(req, res){
    res.setHeader(''Content-Type'', ''text/html'');
    res.writeHead(200, ''ok'', {
        ''Content-Type'': ''text/plain''
    });
    res.end(''hello'');
});

server.listen(3000);
```

而下面的例子，则直接报错。报错信息为 `Error: Can''t set headers after they are sent.`。

```js
var http = require(''http'');

var server = http.createServer(function(req, res){
    res.writeHead(200, ''ok'', {
        ''Content-Type'': ''text/plain''
    });
    res.setHeader(''Content-Type'', ''text/html'');
    res.end(''hello'');
});

server.listen(3000);
```

### 4.5 其他响应头部操作

增、删、改、查 是配套的。下面分别举例说明下，例子太简单就直接上代码了。

```js
// 增
res.setHeader(''Content-Type'', ''text/plain'');

// 删
res.removeHeader(''Content-Type'');

// 改
res.setHeader(''Content-Type'', ''text/plain'');
res.setHeader(''Content-Type'', ''text/html'');  // 覆盖

// 查
res.getHeader(''content-type'');
```

其中略显不同的是 res.getHeader(name)，name 用的是小写，返回值没做特殊处理。

```js
res.setHeader(''Content-Type'', ''TEXT/HTML'');
console.log( res.getHeader(''content-type'') );  // TEXT/HTML

res.setHeader(''Content-Type'', ''text/plain'');
console.log( res.getHeader(''content-type'') );  // text/plain
```

此外，还有不那么常用的：

- res.headersSent：header是否已经发送；
- res.sendDate：默认为true。但为true时，会在response header里自动设置Date首部。

### 4.6 设置响应主体

主要用到 res.write() 以及 res.end() 两个方法。

res.write() API的信息量略大，建议看下[官方文档](https://nodejs.org/api/http.html#http_response_write_chunk_encoding_callback)。

#### 4.6.1 response.write(chunk[, encoding][, callback])

- chunk：响应主体的内容，可以是string，也可以是buffer。当为string时，encoding参数用来指明编码方式。（默认是utf8）
- encoding：编码方式，默认是 utf8。
- callback：当响应体flushed时触发。（TODO 这里想下更好的解释。。。）

使用上没什么难度，只是有些注意事项：

1. 如果 res.write() 被调用时， res.writeHead() 还没被调用过，那么，就会把header flush出去。
2. res.write() 可以被调用多次。
3. 当 res.write(chunk) 第一次被调用时，node 会将 header 信息 以及 chunk 发送到客户端。第二次调用 res.write(chunk) ，node 会认为你是要streaming data（WTF，该怎么翻译）。。。

> Returns true if the entire data was flushed successfully to the kernel buffer. Returns false if all or part of the data was queued in user memory. ''drain'' will be emitted when the buffer is free again.

#### 4.6.2 response.end([data][, encoding][, callback])

掌握了 res.write() 的话，res.end() 就很简单了。res.end() 的用处是告诉nodejs，header、body都给你了，这次响应就到这里吧。

有点像个语法糖，可以看成下面两个调用的组合。至于callback，当响应传递结束后触发。

```js
res.write(data, encoding);
res.end()
```

### 4.7 超时处理

接口：response.setTimeout(msecs, callback)

关于 timeout 事件的说明，同样是言简意赅（WTF），话少信息量大，最好来个demo TODO

> If no ''timeout'' listener is added to the request, the response, or the server, then sockets are destroyed when they time out. If you assign a handler on the request, the response, or the server''s ''timeout'' events, then it is your responsibility to handle timed out sockets.

### 4.8 事件 close/finish

- close：response.end() 被调用前，连接就断开了。此时会触发这个事件。
- finish：响应header、body都已经发送出去（交给操作系统，排队等候传输），但客户端是否实际收到数据为止。（这个事件后，res 上就不会再有其他事件触发）

### 4.9 其他不常用属性/方法

- response.finished：一开始是false，响应结束后，设置为true。
- response.sendDate：默认是true。是否自动设置Date头部。（按HTTP协议是必须要的，除非是调试用，不然不要设置为false）
- response.headersSent：只读属性。响应头部是否已发送。
- response.writeContinue()：发送 HTTP/1.1 100 Continue 消息给客户端，提示说服务端愿意接受客户端的请求，请继续发送请求正文（body)。（TODO 做个demo啥的是大大的好）

## 5.网络服务 http req

### 5.1 概览

本文的重点会放在`req`这个对象上。前面已经提到，它其实是http.IncomingMessage实例，在服务端、客户端作用略微有差异

- 服务端处：获取请求方的相关信息，如request header等。
- 客户端处：获取响应方返回的相关信息，如statusCode等。

服务端例子：

```js
// 下面的 req
var http = require(''http'');
var server = http.createServer(function(req, res){
    console.log(req.headers);
    res.end(''ok'');
});
server.listen(3000);
```

客户端例子

```js
// 下面的res
var http = require(''http'');
http.get(''http://127.0.0.1:3000'', function(res){
    console.log(res.statusCode);
});
```

### 5.2 属性/方法/事件 分类

http.IncomingMessage的属性/方法/事件 不是特别多，按照是否客户端/服务端 特有的，下面进行简单归类。可以看到

- 服务端处特有：url
- 客户端处特有：statusCode、statusMessage

| 类型 |     名称      | 服务端 | 客户端 |
| :--- | :-----------: | :----: | :----: |
| 事件 |    aborted    |   ✓    |   ✓    |
| 事件 |     close     |   ✓    |   ✓    |
| 属性 |    headers    |   ✓    |   ✓    |
| 属性 |  rawHeaders   |   ✓    |   ✓    |
| 属性 |  statusCode   |   ✕    |   ✓    |
| 属性 | statusMessage |   ✕    |   ✓    |
| 属性 |  httpVersion  |   ✓    |   ✓    |
| 属性 |      url      |   ✓    |   ✕    |
| 属性 |    socket     |   ✓    |   ✓    |
| 方法 |  .destroy()   |   ✓    |   ✓    |
| 方法 | .setTimeout() |   ✓    |   ✓    |

### 5.3 服务端的例子

#### 5.3.1 例子一：获取httpVersion/method/url

下面是一个典型的HTTP请求报文，里面最重要的内容包括：HTTP版本、请求方法、请求地址、请求头部。

```http
GET /hello HTTP/1.1
Host: 127.0.0.1:3000
Connection: keep-alive
Cache-Control: no-cache
```

那么，如何获取上面提到的信息呢？很简单，直接上代码

```js
// getClientInfo.js
var http = require(''http'');

var server = http.createServer(function(req, res){
    console.log( ''1、客户端请求url：'' + req.url );
    console.log( ''2、http版本：'' + req.httpVersion );
    console.log( ''3、http请求方法：'' + req.method );
    console.log( ''4、http请求头部'' + JSON.stringify(req.headers) );

    res.end(''ok'');
});

server.listen(3000);
```

效果如下：

```bash
1、客户端请求url：/hello
2、http版本：1.1
3、http请求方法：GET
4、http headers：{"host":"127.0.0.1:3000","connection":"keep-alive","cache-control":"no-cache","user-age
```

#### 5.3.2 例子二：获取get请求参数

服务端代码如下：

```js
// getClientGetQuery.js
var http = require(''http'');
var url = require(''url'');
var querystring = require(''querystring'');

var server = http.createServer(function(req, res){
    var urlObj = url.parse(req.url);
    var query = urlObj.query;
    var queryObj = querystring.parse(query);

    console.log( JSON.stringify(queryObj) );

    res.end(''ok'');
});

server.listen(3000);
```

访问地址 http://127.0.0.1:3000/hello?nick=chyingp&hello=world

服务端输出如下

```bash
{"nick":"chyingp","hello":"world"}
```

#### 5.3.3 例子三：获取post请求参数

服务端代码如下

```js
// getClientPostBody.js
var http = require(''http'');
var url = require(''url'');
var querystring = require(''querystring'');

var server = http.createServer(function(req, res){

    var body = '''';
    req.on(''data'', function(thunk){
        body += thunk;
    });

    req.on(''end'', function(){
        console.log( ''post body is: '' + body );
        res.end(''ok'');
    });
});

server.listen(3000);
```

通过curl构造post请求：

```bash
curl -d ''nick=casper&hello=world'' http://127.0.0.1:3000
```

服务端打印如下：

```bash
post body is: nick=casper&hello=world
```

备注：post请求中，不同的`Content-type`，post body有不小差异，感兴趣的同学可以研究下。

本例中的post请求，HTTP报文大概如下

```http
POST / HTTP/1.1
Host: 127.0.0.1:3000
Content-Type: application/x-www-form-urlencoded
Cache-Control: no-cache

nick=casper&hello=world
```

## 6.网络服务 https

### 6.1 模块概览

这个模块的重要性，基本不用强调了。在网络安全问题日益严峻的今天，网站采用HTTPS是个必然的趋势。

在nodejs中，提供了 https 这个模块来完成 HTTPS 相关功能。从官方文档来看，跟 http 模块用法非常相似。

本文主要包含两部分：

1. 通过客户端、服务端的例子，对https模块进行入门讲解。
2. 如何访问安全证书不受信任的网站。（以 12306 为例子）

篇幅所限，本文无法对 HTTPS协议 及 相关技术体系 做过多讲解，有问题欢迎留言交流。

### 6.2 客户端例子

跟http模块的用法非常像，只不过请求的地址是https协议的而已，代码如下：

```js
var https = require(''https'');

https.get(''https://www.baidu.com'', function(res){
    console.log(''status code: '' + res.statusCode);
    console.log(''headers: '' + JSON.stringify(res.headers));

    res.on(''data'', function(data){
        process.stdout.write(data);
    });
}).on(''error'', function(err){
    console.error(err);
});
```

### 6.3 服务端例子

对外提供HTTPS服务，需要有HTTPS证书。如果你已经有了HTTPS证书，那么可以跳过证书生成的环节。如果没有，可以参考如下步骤

#### 6.3.1 生成证书

**1.创建个目录存放证书。**

```bash
mkdir cert
cd cert
```

**2.生成私钥。**

```text
openssl genrsa -out chyingp-key.pem 2048
```

**3.生成证书签名请求（csr是 Certificate Signing Request的意思）。**

```text
openssl req -new \
  -sha256
  -key chyingp-key.key.pem \
  -out chyingp-csr.pem \
  -subj "/C=CN/ST=Guandong/L=Shenzhen/O=YH Inc/CN=www.chyingp.com"
```

**4.生成证书。**

```text
openssl x509 \
  -req -in chyingp-csr.pem \
  -signkey chyingp-key.pem \
  -out chyingp-cert.pem
```

#### 6.3.2 HTTPS服务端

代码如下：

```js
var https = require(''https'');
var fs = require(''fs'');

var options = {
    key: fs.readFileSync(''./cert/chyingp-key.pem''), // 私钥
    cert: fs.readFileSync(''./cert/chyingp-cert.pem'') // 证书
};

var server = https.createServer(options, function(req, res){
    res.end(''这是来自HTTPS服务器的返回'');
});

server.listen(3000);
```

由于我并没有 www.chyingp.com 这个域名，于是先配置本地host

```text
127.0.0.1 www.chyingp.com
```

启动服务，并在浏览器里访问 [http://www.chyingp.com:3000](http://www.chyingp.com:3000/)。注意，浏览器会提示你证书不可靠，点击 信任并继续访问 就行了。

## 7.URL 接口(代替内置模块url使用)

> nodejs内置模块`url`有些方法要被废弃，我们使用`URL类`代替

浏览器原生提供`URL()`接口，它是一个构造函数，用来构造、解析和编码 URL。一般情况下，通过`window.URL`可以拿到这个构造函数。

### 7.1 对比`url模块`和URL类

| 属性     | url模块 | URL类 |
| -------- | ------- | ----- |
| protocol | `✅`    | `✅`  |
| host     | `✅`    | `✅`  |
| port     | `✅`    | `✅`  |
| hostname | `✅`    | `✅`  |
| search   | `✅`    | `✅`  |
| query    | `✅`    | `-`   |
| path     | `✅`    | `-`   |
| pathname | `✅`    | `✅`  |
| href     | `✅`    | `✅`  |
| hash     | `✅`    | `✅`  |
| origin   | -       | `✅`  |

可以看出来，只有三个字段不同，分别是`query`,`path`,`origin`

```js
打印两个对象的输出

// url模块，url.parse(''link'')
{
  protocol: ''https:'',
  slashes: true,
  auth: null,
  host: ''m.shop.com'',
  port: null,
  hostname: ''m.shop.com'',
  hash: ''#detail'',
  search: ''?id=4433&name=%E6%9D%8E%E5%A4%87&directCompanyId=&mobile=18951431099'',
  query: ''id=4433&name=%E6%9D%8E%E5%A4%87&directCompanyId=&mobile=18951431099'',
  pathname: ''/home/share'',
  path: ''/home/share?id=4433&name=%E6%9D%8E%E5%A4%87&directCompanyId=&mobile=18951431099'',
  href: ''https://m.shop.com/home/share?id=4433&name=%E6%9D%8E%E5%A4%87&directCompanyId=&mobile=18951431099#detail''
}
// new URL()
{
  href: ''https://m.shop.com/home/share?id=4433&name=%E6%9D%8E%E5%A4%87&directCompanyId=&mobile=18951431099#detail'',
  origin: ''https://m.shop.com'',
  protocol: ''https:'',
  username: '''',
  password: '''',
  host: ''m.shop.com'',
  hostname: ''m.shop.com'',
  port: '''',
  pathname: ''/home/share'',
  search: ''?id=4433&name=%E6%9D%8E%E5%A4%87&directCompanyId=&mobile=18951431099'',
  searchParams: URLSearchParams {
    ''id'' => ''4433'',
    ''name'' => ''李备'',
    ''directCompanyId'' => '''',
    ''mobile'' => ''18951431099'' },
  hash: ''#detail''
}
```

### 7.2 构造函数

`URL()`作为构造函数，可以生成 URL 实例。它接受一个表示 URL 的字符串作为参数。如果参数不是合法的 URL，会报错。

```js
var url = new URL(''http://www.example.com/index.html'');
url.href
// "http://www.example.com/index.html"
```

上面示例生成了一个 URL 实例，用来代表指定的网址。

除了字符串，`URL()`的参数也可以是另一个 URL 实例。这时，`URL()`会自动读取该实例的`href`属性，作为实际参数。

如果 URL 字符串是一个相对路径，那么需要表示绝对路径的第二个参数，作为计算基准。

```js
var url1 = new URL(''index.html'', ''http://example.com'');
url1.href
// "http://example.com/index.html"

var url2 = new URL(''page2.html'', ''http://example.com/page1.html'');
url2.href
// "http://example.com/page2.html"

var url3 = new URL(''..'', ''http://example.com/a/b.html'')
url3.href
// "http://example.com/"
```

上面代码中，返回的 URL 实例的路径都是在第二个参数的基础上，切换到第一个参数得到的。最后一个例子里面，第一个参数是`..`，表示上层路径。

### 7.3 实例属性

URL 实例的属性与`Location`对象的属性基本一致，返回当前 URL 的信息。

- URL.href：返回整个 URL
- URL.protocol：返回协议，以冒号`:`结尾
- URL.hostname：返回域名
- URL.host：返回域名与端口，包含`:`号，默认的80和443端口会省略
- URL.port：返回端口
- URL.origin：返回协议、域名和端口
- URL.pathname：返回路径，以斜杠`/`开头
- URL.search：返回查询字符串，以问号`?`开头
- URL.searchParams：返回一个`URLSearchParams`实例，该属性是`Location`对象没有的
- URL.hash：返回片段识别符，以井号`#`开头
- URL.password：返回域名前面的密码
- URL.username：返回域名前面的用户名

```js
var url = new URL(''http://user:passwd@www.example.com:4097/path/a.html?x=111#part1'');

url.href
// "http://user:passwd@www.example.com:4097/path/a.html?x=111#part1"
url.protocol
// "http:"
url.hostname
// "www.example.com"
url.host
// "www.example.com:4097"
url.port
// "4097"
url.origin
// "http://www.example.com:4097"
url.pathname
// "/path/a.html"
url.search
// "?x=111"
url.searchParams
// URLSearchParams {}
url.hash
// "#part1"
url.password
// "passwd"
url.username
// "user"
```

这些属性里面，只有`origin`属性是只读的，其他属性都可写，并且会立即生效。

```js
var url = new URL(''http://example.com/index.html#part1'');

url.pathname = ''index2.html'';
url.href // "http://example.com/index2.html#part1"

url.hash = ''#part2'';
url.href // "http://example.com/index2.html#part2"
```

上面代码中，改变 URL 实例的`pathname`属性和`hash`属性，都会实时反映在 URL 实例当中。

## 8.URLSearchParams 对象(代替内置模块querystring使用)

> 1. nodejs内置模块`querystring`有些方法要被废弃，我们使用`URLSearchParams API `构造代替
> 2. 如果你的nodejs版本大于18，可以使用`const querystring= require(''node:querystring'')`
>    ``querystring`比`URLSearchParams`性能更高，但不是 标准化的 API。使用`URLSearchParams`当性能不重要或 当需要与浏览器代码兼容时。
> 3. 还可以安装`qs`模块，使用方式和`querystring`一样

### 8.1 概述

`URLSearchParams`对象是浏览器的原生对象，用来构造、解析和处理 URL 的查询字符串（即 URL 问号后面的部分）。

它本身也是一个构造函数，可以生成实例。参数可以为查询字符串，起首的问号`?`有没有都行，也可以是对应查询字符串的数组或对象。

```js
// 方法一：传入字符串
var params = new URLSearchParams(''?foo=1&bar=2'');
// 等同于
var params = new URLSearchParams(document.location.search);

// 方法二：传入数组
var params = new URLSearchParams([[''foo'', 1], [''bar'', 2]]);

// 方法三：传入对象
var params = new URLSearchParams({''foo'' : 1 , ''bar'' : 2});
```

`URLSearchParams`会对查询字符串自动编码。

```js
var params = new URLSearchParams({''foo'': ''你好''});
params.toString() // "foo=%E4%BD%A0%E5%A5%BD"
```

上面代码中，`foo`的值是汉字，`URLSearchParams`对其自动进行 URL 编码。

浏览器向服务器发送表单数据时，可以直接使用`URLSearchParams`实例作为表单数据。

```js
const params = new URLSearchParams({foo: 1, bar: 2});
fetch(''https://example.com/api'', {
  method: ''POST'',
  body: params
}).then(...)
```

上面代码中，`fetch`命令向服务器发送命令时，可以直接使用`URLSearchParams`实例。

`URLSearchParams`可以与`URL()`接口结合使用。

```js
var url = new URL(window.location);
var foo = url.searchParams.get(''foo'') || ''somedefault'';
```

上面代码中，URL 实例的`searchParams`属性就是一个`URLSearchParams`实例，所以可以使用`URLSearchParams`接口的`get`方法。

`URLSearchParams`实例有遍历器接口，可以用`for...of`循环遍历。

```js
var params = new URLSearchParams({''foo'': 1 , ''bar'': 2});

for (var p of params) {
  console.log(p[0] + '': '' + p[1]);
}
// foo: 1
// bar: 2
```

`URLSearchParams`没有实例属性，只有实例方法。

### 8.2 URLSearchParams.toString()

`toString`方法返回实例的字符串形式。

```js
var url = new URL(''https://example.com?foo=1&bar=2'');
var params = new URLSearchParams(url.search);

params.toString() // "foo=1&bar=2''
```

那么需要字符串的场合，会自动调用`toString`方法。

```js
var params = new URLSearchParams({version: 2.0});
window.location.href = location.pathname + ''?'' + params;
```

上面代码中，`location.href`赋值时，可以直接使用`params`对象。这时就会自动调用`toString`方法。

### 8.3 URLSearchParams.has()

`has()`方法返回一个布尔值，表示查询字符串是否包含指定的键名。

```js
var params = new URLSearchParams({''foo'': 1 , ''bar'': 2});
params.has(''bar'') // true
params.has(''baz'') // false
```

### 8.4 URLSearchParams.get()，URLSearchParams.getAll()

`get()`方法用来读取查询字符串里面的指定键。它接受键名作为参数。

```js
var params = new URLSearchParams(''?foo=1'');
params.get(''foo'') // "1"
params.get(''bar'') // null
```

两个地方需要注意。第一，它返回的是字符串，如果原始值是数值，需要转一下类型；第二，如果指定的键名不存在，返回值是`null`。

如果有多个的同名键，`get`返回位置最前面的那个键值。

```js
var params = new URLSearchParams(''?foo=3&foo=2&foo=1'');
params.get(''foo'') // "3"
```

上面代码中，查询字符串有三个`foo`键，`get`方法返回最前面的键值`3`。

`getAll()`方法返回一个数组，成员是指定键的所有键值。它接受键名作为参数。

```js
var params = new URLSearchParams(''?foo=1&foo=2'');
params.getAll(''foo'') // ["1", "2"]
```

上面代码中，查询字符串有两个`foo`键，`getAll`返回的数组就有两个成员。

### 8.5 URLSearchParams.keys()，URLSearchParams.values()，URLSearchParams.entries()

这三个方法都返回一个遍历器对象，供`for...of`循环遍历。它们的区别在于，`keys`方法返回的是键名的遍历器，`values`方法返回的是键值的遍历器，`entries`返回的是键值对的遍历器。

```js
var params = new URLSearchParams(''a=1&b=2'');

for(var p of params.keys()) {
  console.log(p);
}
// a
// b

for(var p of params.values()) {
  console.log(p);
}
// 1
// 2

for(var p of params.entries()) {
  console.log(p);
}
// ["a", "1"]
// ["b", "2"]
```

如果直接对`URLSearchParams`进行遍历，其实内部调用的就是`entries`接口。

```js
for (var p of params) {}
// 等同于
for (var p of params.entries()) {}
```

## 9.qs模块

qs是一个npm仓库所管理的包,可通过npm install qs命令进行安装.

1. qs.parse()将URL解析成对象的形式
2. qs.stringify()将对象 序列化成URL的形式，以&进行拼接

```javascript
const qs = require(''qs'');

1.qs.parse()
const str = "username=''admin''&password=''123456''";
console.log(qs.parse(str));
// Object { username: "admin", password: "123456" }

2.qs.stringify()
const a = qs.stringify({ username: ''admin'', password: ''123456'' });
console.log(a);
// username=admin&password=123456
```

```js
qs.stringify() 和JSON.stringify()有什么区别?

var a = {name:''hehe'',age:10};
qs.stringify序列化结果如
name=hehe&age=10
--------------------
而JSON.stringify序列化结果如下：
"{"a":"hehe","age":10}"
```', 'https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg@master/blog/coverImage/21f422b9-19d2-4521-8067-1634701cf365.png', 1, 0, 0, '2026-03-03 16:02:52', '2026-03-03 16:55:58')
ON CONFLICT DO NOTHING;

INSERT INTO "articles" ("id", "user_id", "category_id", "title", "summary", "content", "cover_image", "view_count", "favorite_count", "comment_count", "created_at", "updated_at") VALUES
  (9, 1, 2, 'nodejs内置模块（中）', '本文作为 Node.js 内置模块系列中篇，重点讲解路径处理 path 模块、文件系统 fs 模块与事件驱动 events 模块的核心用法，助力开发者熟练掌握 Node.js 本地文件、路径与事件相关开发能力。', '## 1.路径处理模块 path

### 1.1 模块概览

在nodejs中，path是个使用频率很高，但却让人又爱又恨的模块。部分因为文档说的不够清晰，部分因为接口的平台差异性。

将path的接口按照用途归类，仔细琢磨琢磨，也就没那么费解了。

### 1.2 获取路径/文件名/扩展名

- 获取路径：path.dirname(filepath)
- 获取文件名：path.basename(filepath)
- 获取扩展名：path.extname(filepath)

#### 1.2.1 获取所在路径

例子如下：

```javascript
var path = require(''path'');
var filepath = ''/tmp/demo/js/test.js'';

// 输出：/tmp/demo/js
console.log( path.dirname(filepath) );
```

#### 1.2.2 获取文件名

严格意义上来说，path.basename(filepath) 只是输出路径的最后一部分，并不会判断是否文件名。

但大部分时候，我们可以用它来作为简易的“获取文件名“的方法。

```javascript
var path = require(''path'');

// 输出：test.js
console.log( path.basename(''/tmp/demo/js/test.js'') );

// 输出：test
console.log( path.basename(''/tmp/demo/js/test/'') );

// 输出：test
console.log( path.basename(''/tmp/demo/js/test'') );
```

如果只想获取文件名，单不包括文件扩展呢？可以用上第二个参数。

```javascript
// 输出：test
console.log( path.basename(''/tmp/demo/js/test.js'', ''.js'') );
```

#### 1.2.3 获取文件扩展名

简单的例子如下：

```javascript
var path = require(''path'');
var filepath = ''/tmp/demo/js/test.js'';

// 输出：.js
console.log( path.extname(filepath) );
```

更详细的规则是如下：（假设 path.basename(filepath) === B ）

- 从B的最后一个`.`开始截取，直到最后一个字符。
- 如果B中不存在`.`，或者B的第一个字符就是`.`，那么返回空字符串。

直接看[官方文档](https://nodejs.org/api/path.html#path_path_extname_path)的例子

```javascript
path.extname(''index.html'')
// returns ''.html''

path.extname(''index.coffee.md'')
// returns ''.md''

path.extname(''index.'')
// returns ''.''

path.extname(''index'')
// returns ''''

path.extname(''.index'')
// returns ''''
```

### 1.3 路径组合

- path.join([...paths])
- path.resolve([...paths])

#### 1.3.1 path.resolve() 生成完成的绝对路径

语法格式：

```js
path.resolve([...myPaths])
```

解释：

- 将路径或路径片段的序列解析为绝对路径。
- 返回的路径是**从右往左**处理，后面的每个 myPath 被依次解析，直到构造出一个完整的绝对路径。

> 你可以想象现在你在shell下面，从左到右运行一遍`cd path`命令，最终获取的绝对路径/文件名，就是这个接口所返回的结果了。

代码举例：

```js
const path = require(''path'');

let arr1 = [''/foo1/foo2'', ''dselegent'', ''foo3''];
let result1 = path.resolve(...arr1);
console.log(result1); // 打印结果：/foo1/foo2/dselegent/foo3

let arr2 = [''/foo1/foo2'', ''/dselegent'', ''foo3''];
let result2 = path.resolve(...arr2);
console.log(result2); // 打印结果：/dselegent/foo3

```

```javascript
const path = require(''path'');

// 假设当前工作路径是 /Users/a/Documents/git-code/nodejs-learning-guide/examples/2016.11.08-node-path

// 输出 /Users/a/Documents/git-code/nodejs-learning-guide/examples/2016.11.08-node-path
console.log( path.resolve('''') )

// 输出 /Users/a/Documents/git-code/nodejs-learning-guide/examples/2016.11.08-node-path
console.log( path.resolve(''.'') )

// 输出 /foo/bar/baz
console.log( path.resolve(''/foo/bar'', ''./baz'') );

// 输出 /foo/bar/baz
console.log( path.resolve(''/foo/bar'', ''./baz/'') );

// 输出 /tmp/file
console.log( path.resolve(''/foo/bar'', ''/tmp/file/'') );

// 输出 /Users/a/Documents/git-code/nodejs-learning-guide/examples/2016.11.08-node-path/www/js/mod.js
console.log( path.resolve(''www'', ''js/upload'', ''../mod.js'') );
```

#### 1.3.2 path.join() 将多个路径进行拼接

如果是我们手动拼接路径，容易出错。这个时候，可以利用 path.join() 方法将路径进行拼接。

语法格式：

```js
path.join([...paths]);
```

解释：使用平台特定的分隔符作为定界符将所有给定的 path 片段连接在一起，然后规范化生成的路径。

代码举例：

```js
const path = require(''path'');

const result1 = path.join(__dirname, ''./app.js'');
console.log(result1); // 返回：/Users/smyhvae/dselegent/app.js

const result2 = path.join(''/foo1'', ''foo2'', ''./foo3'');
console.log(result2); // 返回：/foo1/foo2/foo3

const result3 = path.join(''/foo1'', ''foo2'', ''/foo3'');
console.log(result3); // 返回：/foo1/foo2/foo3
```

#### 1.3.3 path.resolve 和 path.join 区别

path.resolve 和 path.join 都是属于 path 核心模块下的方法，用来拼接路径。

都可以拼接成一个完整路径.

```js
const path = require("path");

var dirname = ''/User/Desktop'';
var basename = ''abc.txt'';

path.join(dirname, basename);  // /User/Desktop/abc.txt

path.resolve(dirname, basename);  // /User/Desktop/abc.txt
```

如果 dirname 是以 ./ 、../、不加 / 开头的话，那么 resolve 会找到磁盘下的根目录

```javascript
const path = require("path");

var dirname = ''../User/Desktop'';
var basename = ''abc.txt'';

path.join(dirname, basename);  // ../User/Desktop/abc.txt

path.resolve(dirname, basename);  // /Users/Desktop/node/User/Desktop/abc.txt
```

如果 basename 是以 / 开头的，那么 resolve 就会直接返回 basename

```javascript
const path = require("path");

var dirname = ''/User/Desktop'';
var basename = ''/abc.txt'';

path.join(dirname, basename);  // /User/Desktop/abc.txt

path.resolve(dirname, basename);  // /abc.txt
```

### 1.4 几个常见路径

- `__dirname`：这是一个常量，表示：当前执行文件所在**完整目录**。
- `__filename`：这是一个常量。表示：当前执行文件的**完整目录 + 文件名**。
- `process.cwd`：获取当前执行 Node命令 时的目录名。

代码举例：

```js
console.log(__dirname);

console.log(__filename);

console.log(process.cwd());
```

运行结果：

```bash
$ node app.js

/Users/smyhvae/dselegent
/Users/smyhvae/dselegent/app.js
/Users/smyhvae/dselegent
```

## 2.本地文件操作模块 fs

> ### Node.js 中的同步和异步的区别
>
> fs模块对文件的几乎所有操作都有同步和异步两种形式。例如：readFile() 和 readFileSync()。
>
> 区别：
>
> - 同步调用会阻塞代码的执行，异步则不会。
> - 异步调用会将 读取任务 下达到任务队列，直到任务执行完成才会回调。
> - 异常处理方面：同步必须使用 try catch 方式，异步可以通过回调函数的第一个参数。【重要】

### 2.1 文件读取

**同步读取**

```javascript
var fs = require(''fs'');
var data;

try{
    data = fs.readFileSync(''./fileForRead.txt'', ''utf8'');
    console.log(''文件内容: '' + data);
}catch(err){
    console.error(''读取文件出错: '' + err.message);
}
```

输出如下：

```bash
/usr/local/bin/node readFileSync.js
文件内容: hello world
```

**异步读取**

```javascript
var fs = require(''fs'');

fs.readFile(''./fileForRead.txt'', ''utf8'', function(err, data){
    if(err){
        return console.error(''读取文件出错: '' + err.message);
    }
    console.log(''文件内容: '' + data);
});
```

输出如下

```bash
/usr/local/bin/node readFile.js
文件内容: hello world
```

> **fs/promises 从 Node.js 14 开始可用**
> 从 Node.js 14 开始，fs 模块提供了两种使用基于 promises 的文件系统的方法。这些 promises 可以通过 `require(''fs'').promises` 或 `require(''fs/promises'') `获得。

```js
import { readFile } from ''fs/promises'';

try {
  const contents = await readFile(filePath, { encoding: ''utf8'' });
  console.log(contents);
} catch (err) {
  console.error(err.message);
}
```

### 2.2 文件写入

备注：以下代码，如果文件不存在，则创建文件；如果文件存在，则覆盖文件内容；

**异步写入**

```javascript
var fs = require(''fs'');

fs.writeFile(''./fileForWrite.txt'', ''hello world'', ''utf8'', function(err){
    if(err) throw err;
    console.log(''文件写入成功'');
});
```

**同步写入**

```javascript
var fs = require(''fs'');

try{
    fs.writeFileSync(''./fileForWrite1.txt'', ''hello world'', ''utf8'');
    console.log(''文件写入成功'');
}catch(err){
    throw err;
}
```

**promises**

```js
import { writeFile } from ''fs/promises'';

try {
  const contents = await writeFile(''message.txt'', ''hello world'', { encoding: ''utf8'' });
  console.log(contents);
} catch (err) {
  // When a request is aborted - err is an AbortError
  console.error(err);
}
```

### 2.3 文件是否存在

`fs.exists()`已经是`deprecated`状态，现在可以通过下面代码判断文件是否存在。

**异步本**

```js
const fs = require(''fs'')

//检查文件是否存在于当前目录中
fs.access(''package.json'', fs.constants.F_OK, err => {
    if(err) {
        console.log(''package.json不存在于当前目录中'')
        return
    }
    console.log(''package.json存在于当前目录中'')
})

fs.access(''index.js'', fs.constants.F_OK, err => {
    if(err) {
        console.log(''index.js不存在于当前目录中'')
        return
    }
    console.log(''index.js存在于当前目录中'')
})
```

`fs.access()`除了判断文件是否存在（默认模式），还可以用来判断文件的权限。

备忘：`fs.constants.F_OK`等常量无法获取（node v6.1，mac 10.11.4下，`fs.constants`是`undefined`）

**同步**

```js
import { accessSync, constants } from ''fs'';

try {
  accessSync(''etc/passwd'', constants.R_OK );
  console.log(''can read'');
} catch (err) {
  console.error(''no access!'');
}
```

**promises**

```js
import { access, constants } from ''node:fs/promises'';

try {
  await access(''/etc/passwd'', constants.R_OK);
  console.log(''can access'');
} catch {
  console.error(''cannot access'');
}
```

### 2.4 删除文件

**异步版本**

```javascript
var fs = require(''fs'');

fs.unlink(''./fileForUnlink.txt'', function(err){
    if(err) throw err;
    console.log(''文件删除成功'');
});
```

**同步版本**

```js
import { unlinkSync } from ''fs'';

try {
  unlinkSync(''/tmp/hello'');
  console.log(''successfully deleted /tmp/hello'');
} catch (err) {
  // handle the error
}
```

**promises**

```js
import { unlink } from ''fs/promises'';

try {
  await unlink(''/tmp/hello'');
  console.log(''successfully deleted /tmp/hello'');
} catch (err) {
  // handle the error
}
```

### 2.5 创建目录

**异步版本**（如果目录已存在，会报错）

```javascript
// fs.mkdir(path[, mode], callback)
var fs = require(''fs'');

fs.mkdir(''sub'', function(err){
    if(err) throw err;
    console.log(''创建目录成功'');
});
```

**同步版本**

```javascript
// fs.mkdirSync(path[, mode])
var fs = require(''fs'');

try{
    fs.mkdirSync(''hello'');
    console.log(''创建目录成功'');
}catch(e){
    throw e;
}
```

**promises**

```js
import { mkdir } from ''fs/promises'';

try {
  const createDir = await mkdir(projectFolder, { recursive: true });
  console.log(`created ${createDir}`);
} catch (err) {
  console.error(err.message);
}
```

### 2.6 遍历目录

同步版本，注意：`fs.readdirSync()`只会读一层，所以需要判断文件类型是否目录，如果是，则进行递归遍历。

```js
// fs.readdirSync(path[, options])

var fs = require(''fs'');
var path = require(''path'');

var getFilesInDir = function(dir){

    var results = [ path.resolve(dir) ];
    var files = fs.readdirSync(dir, ''utf8'');

    files.forEach(function(file){

        file = path.resolve(dir, file);

        var stats = fs.statSync(file);

        if(stats.isFile()){
            results.push(file);
        }else if(stats.isDirectory()){
            results = results.concat( getFilesInDir(file) );
        }
    });

    return results;
};

var files = getFilesInDir(''../'');
console.log(files);
```

### 2.7 读取目录

```js
import { readdir } from ''fs/promises'';

try {
  const files = await readdir(path);
  for (const file of files)
    console.log(file);
} catch (err) {
  console.error(err);
}
```

### 2.8 删除目录

```js
// 删除目录(前提没有文件在里面)
fs.rmdir(''./avatar'', err => {
  if (err && err.code === ''ENOENT'') {
    console.log(''目录不存在'');
  }
});
```

### 2.9 删除整个目录

```js
//1
const fs = require("fs")
fs.("./avatar",(err,data)=>{
    // console.log(data)
    data.forEach(item=>{
        fs.unlinkSync(`./avatar/${item}`)
    })

    fs.rmdir("./avatar",(err)=>{
        console.log(err)
    })
})

//2
const fs = require(''fs'')
fs.readdir("./avatar").then(async (data)=>{
    let arr = []
    data.forEach(item=>{
        arr.push(fs.unlink(`./avatar/${item}`))
    })
    await Promise.all(arr)
    fs.rmdir("./avatar")
})

//3
const fs = require(''fs'').promises;
fs.readdir(''./image2'').then(async data => {
  await Promise.all(data.map(item => fs.unlink(`./image2/${item}`)));
  await fs.rmdir(''./image2'');
});
```

### 2.10 文件重命名

**异步版本**

```javascript
// fs.rename(oldPath, newPath, callback)
var fs = require(''fs'');

fs.rename(''./hello'', ''./world'', function(err){
    if(err) throw err;
    console.log(''重命名成功'');
});
```

**同步版本**

```js
// fs.renameSync(oldPath, newPath)
var fs = require(''fs'');

fs.renameSync(''./world'', ''./hello'');
```

**promises**

```js
import { rename } from ''fs/promises'';

try {
  await rename(''./world'', ''./hello'');
  console.log(`rename`);
} catch (err) {
  console.error(err.message);
}
```

### 2.11 获取文件状态

1.异步：fs.stat(path,callback):
path是一个表示路径的字符串,callback接收两个参数(err,stats),其中stats就是fs.stats的一个实例；

2.同步：fs.statSync(path)
只接收一个path变量，fs.statSync(path)其实是一个fs.stats的一个实例；

方法

- stats.isFile() -- 是否文件
- stats.isDirectory() -- 是否目录

```js
// Node.js program to demonstrate the
// fs.statSync() method

// Import the filesystem module
const fs = require(''fs'');

// Getting information for a file
statsObj = fs.statSync("test_file.txt");

console.log(statsObj);
console.log("Path is file:", statsObj.isFile());
console.log("Path is directory:", statsObj.isDirectory());

// Getting information for a directory
statsObj = fs.statSync("test_directory");

console.log(statsObj);
console.log("Path is file:", statsObj.isFile());
console.log("Path is directory:", statsObj.isDirectory());
```

输出：

```js
Stats {
  dev:3229478529,
  mode:33206,
  nlink:1,
  uid:0,
  gid:0,
  rdev:0,
  blksize:4096,
  ino:1970324837039946,
  size:0,
  blocks:0,
  atimeMs:1582306776282,
  mtimeMs:1582482953967,
  ctimeMs:1582482953968.2532,
  birthtimeMs:1582306776282.142,
  atime:2020-02-21T17:39:36.282Z,
  mtime:2020-02-23T18:35:53.967Z,
  ctime:2020-02-23T18:35:53.968Z,
  birthtime:2020-02-21T17:39:36.282Z
}
Path is file:true
Path is directory:false
Stats {
  dev:3229478529,
  mode:16822,
  nlink:1,
  uid:0,
  gid:0,
  rdev:0,
  blksize:4096,
  ino:562949953486669,
  size:0,
  blocks:0,
  atimeMs:1582482965037.8445,
  mtimeMs:1581074249467.7114,
  ctimeMs:1582482964979.8303,
  birthtimeMs:1582306776288.1958,
  atime:2020-02-23T18:36:05.038Z,
  mtime:2020-02-07T11:17:29.468Z,
  ctime:2020-02-23T18:36:04.980Z,
  birthtime:2020-02-21T17:39:36.288Z
}
Path is file:false
Path is directory:true
```

### 2.12 追加文件内容

> fs.appendFile(file, data[, options], callback)

- file：可以是文件路径，也可以是文件句柄。（还可以是buffer？）
- data：要追加的内容。string或者buffer。
- options
  - encoding：编码，默认是`utf8`
  - mode：默认是`0o666`
  - flag：默认是`a`

注意：如果`file`是文件句柄，那么

- 开始追加数据前，file需要已经打开。
- file需要手动关闭。

```javascript
var fs = require(''fs'');

fs.appendFile(''./extra/fileForAppend.txt'', ''hello'', ''utf8'', function(err){
    if(err) throw err;
    console.log(''append成功'');
});
```

## 3.事件机制模块 events

Node.js 有多个内置的事件，我们可以通过引入 events 模块，并通过实例化 EventEmitter 类来绑定和监听事件，如下实例：

```javascript
// 引入 events 模块
var EventEmitter = require(''events'');
// 创建 eventEmitter 对象
var event = new EventEmitter();
```

以下程序绑定事件处理程序：

```javascript
// 绑定事件及事件的处理程序
eventEmitter.on(''eventName'', eventHandler);
```

我们可以通过程序触发事件：

```javascript
// 触发事件
eventEmitter.emit(''eventName'');
```

`EventEmitter `的每个事件由一个事件名和若干个参数组成，事件名是一个字符串，通常表达一定的语义。对于每个事件，`EventEmitter `支持 若干个事件监听器。

当事件触发时，注册到这个事件的事件监听器被依次调用，事件参数作为回调函数参数传递。

让我们以下面的例子解释这个过程：

```javascript
// 引入 events 模块
var EventEmitter = require(''events'');
// 创建 eventEmitter 对象
var event = new EventEmitter();
event.on(''someEvent'', function(arg1, arg2) {
    console.log(''listener1'', arg1, arg2);
});
event.on(''someEvent'', function(arg1, arg2) {
    console.log(''listener2'', arg1, arg2);
});
event.emit(''someEvent'', ''arg1 参数'', ''arg2 参数'');
```

执行以上代码，运行的结果如下：

```bash
$ node event.js
listener1 arg1 参数 arg2 参数
listener2 arg1 参数 arg2 参数
```

以上例子中，event 为事件 someEvent 注册了两个事件监听器，然后触发了 someEvent 事件。

运行结果中可以看到两个事件监听器回调函数被先后调用。 这就是`EventEmitter`最简单的用法。

`EventEmitter `提供了多个属性，如 **on** 和 **emit**。**on** 函数用于绑定事件函数，**emit** 属性用于触发一个事件', 'https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg@master/blog/coverImage/bf7cc70e-3c66-4b18-a69f-fcc46dc4b6ce.png', 2, 0, 0, '2026-03-03 16:06:29', '2026-03-03 16:55:56')
ON CONFLICT DO NOTHING;

INSERT INTO "articles" ("id", "user_id", "category_id", "title", "summary", "content", "cover_image", "view_count", "favorite_count", "comment_count", "created_at", "updated_at") VALUES
  (10, 1, 2, 'nodejs内置模块（下）', '本文作为 Node.js 内置模块系列下篇，详细介绍流处理 stream、资源压缩 zip、数据加密 crypto 三大核心模块的用法与应用场景，帮助开发者掌握高效数据处理、文件压缩与安全加密能力。', '## 1.stream 模块

`stream`是Node.js提供的又一个仅在服务区端可用的模块，目的是支持“流”这种数据结构。

什么是流？流是一种抽象的数据结构。想象水流，当在水管中流动时，就可以从某个地方（例如自来水厂）源源不断地到达另一个地方（比如你家的洗手池）。我们也可以把数据看成是数据流，比如你敲键盘的时候，就可以把每个字符依次连起来，看成字符流。这个流是从键盘输入到应用程序，实际上它还对应着一个名字：标准输入流（stdin）。

如果应用程序把字符一个一个输出到显示器上，这也可以看成是一个流，这个流也有名字：标准输出流（stdout）。流的特点是数据是有序的，而且必须依次读取，或者依次写入，不能像Array那样随机定位。

有些流用来读取数据，比如从文件读取数据时，可以打开一个文件流，然后从文件流中不断地读取数据。有些流用来写入数据，比如向文件写入数据时，只需要把数据不断地往文件流中写进去就可以了。

在Node.js中，流也是一个对象，我们只需要响应流的事件就可以了：`data`事件表示流的数据已经可以读取了，`end`事件表示这个流已经到末尾了，没有数据可以读取了，`error`事件表示出错了。



### 1.1 读取流

```javascript
const fs = require(''fs'');

//创建读取流
let rs = fs.createReadStream(''hello.txt'', ''utf-8'');

rs.on(''open'', function () {
  console.log(''读取的文件已打开'');
}).on(''close'', function () {
  console.log(''读取流结束'');
}).on(''error'', err => {
  console.log(err);
}).on(''data'', function (chunk) {
  //每一批数据流入完成
  console.log(''单批数据流入:'' + chunk.length);
  console.log(chunk);
});
```

要注意，`data`事件可能会有多次，每次传递的`chunk`是流的一部分数据。

**读取视频**

```javascript
const fs = require(''fs'');

//创建读取流
let rs = fs.createReadStream(''video.mp4'');

//每一批数据流入完成
rs.on(''data'', function (chunk) {
  console.log(''单批数据流入:'' + chunk.length);
  console.log(chunk);
});
```

![](https://tva1.sinaimg.cn/large/0074UQWJgy1h3eigfl898j31750iztjs.jpg)

### 1.2 写入流

要以流的形式写入文件，只需要不断调用`write()`方法，最后以`end()`结束：

```javascript
const fs = require(''fs'');

//创建写入流
let ws = fs.createWriteStream(''hello.txt'', ''utf-8'');

//监听文件打开事件
ws.on(''open'', function () {
  console.log(''文件打开'');
});

//监听文件关闭事件
ws.on(''close'', function () {
  console.log(''文件写入完成，关闭'');
});

//文件流式写入
ws.write(''helloworld1!'', function (err) {
  if (err) {
    console.log(err);
  } else {
    console.log(''内容1流入完成'');
  }
});
ws.write(''helloworld2!'', function (err) {
  if (err) {
    console.log(err);
  } else {
    console.log(''内容2流入完成'');
  }
});

//文件写入完成
ws.end(function () {
  console.log(''文件写入关闭'');
});
```

`pipe` 就像可以把两个水管串成一个更长的水管一样，两个流也可以串起来。一个`Readable`流和一个`Writable`流串起来后，所有的数据自动从`Readable`流进入`Writable`流，这种操作叫`pipe`。

在Node.js中，`Readable`流有一个`pipe()`方法，就是用来干这件事的。

让我们用`pipe()`把一个文件流和另一个文件流串起来，这样源文件的所有数据就自动写入到目标文件里了，所以，这实际上是一个复制文件的程序：

```javascript
const fs = require(''fs'');

//创建读取流
let rs = fs.createReadStream(''video.mp4'');
let ws = fs.createWriteStream(''b.mp4'');

rs.on(''close'', function () {
  console.log(''读取流结束'');
});

rs.pipe(ws);
```

**pipe原理**

```javascript
const fs = require(''fs'');

//创建读取流
let rs = fs.createReadStream(''video.mp4'');
let ws = fs.createWriteStream(''b.mp4'');

rs.on(''close'', function () {
  ws.end();
  console.log(''读取流结束'');
});

//每一批数据流入完成
rs.on(''data'', function (chunk) {
  console.log(''单批数据流入:'' + chunk.length);
  ws.write(chunk, () => {
    console.log(''单批输入流入完成'');
  });
});
```

## 2.资源压缩模块 zip

### 2.1 概览

做过web性能优化的同学，对性能优化大杀器**gzip**应该不陌生。浏览器向服务器发起资源请求，比如下载一个js文件，服务器先对资源进行压缩，再返回给浏览器，以此节省流量，加快访问速度。

浏览器通过HTTP请求头部里加上**Accept-Encoding**，告诉服务器，“你可以用gzip，或者defalte算法压缩资源”。

> Accept-Encoding:gzip, deflate

那么，在nodejs里，是如何对资源进行压缩的呢？答案就是**Zlib**模块。=

### 2.2 压缩的例子

非常简单的几行代码，就完成了本地文件的gzip压缩。

```javascript
var fs = require(''fs'');
var zlib = require(''zlib'');

var gzip = zlib.createGzip();

var readstream = fs.createReadStream(''./extra/fileForCompress.txt'');
var writestream = fs.createWriteStream(''./extra/fileForCompress.txt.gz'');

readstream.pipe(gzip).pipe(writestream);
```

### 2.3 解压的例子

同样非常简单，就是个反向操作。

```javascript
var fs = require(''fs'');
var zlib = require(''zlib'');

var gunzip = zlib.createGunzip();

var readstream  = fs.createReadStream(''./extra/fileForCompress.txt.gz'');
var writestream  = fs.createWriteStream(''./extra/fileForCompress1.txt'');

readstream.pipe(gunzip).pipe(writestream);
```

### 2.4 服务端gzip压缩

首先判断 是否包含 **accept-encoding** 首部，且值为**gzip**。

- 否：返回未压缩的文件。
- 是：返回gzip压缩后的文件。

```js
var http = require(''http'');
var zlib = require(''zlib'');
var fs = require(''fs'');
var filepath = ''./extra/fileForGzip.html'';

var server = http.createServer(function(req, res){
    var acceptEncoding = req.headers[''accept-encoding''];
    var gzip;
    
    if(acceptEncoding.indexOf(''gzip'')!=-1){ // 判断是否需要gzip压缩
        
        gzip = zlib.createGzip();
        
        // 记得响应 Content-Encoding，告诉浏览器：文件被 gzip 压缩过
        res.writeHead(200, {
            ''Content-Encoding'': ''gzip''
        });
        fs.createReadStream(filepath).pipe(gzip).pipe(res);
    
    }else{

        fs.createReadStream(filepath).pipe(res);
    }

});

server.listen(''3000'');

```

**将js大文件返回**

```javascript
const fs = require(''fs'');
const zlib = require(''zlib'');//这两个要写在fs模块后面
const gzip = zlib.createGzip();
const http = require(''http'');

http
  .createServer((req, res) => {
    let rs = fs.createReadStream(''hello.js'');
    res.writeHead(200, {
      ''Content-Type'': ''application/x-javascript;charset=utf-8'',
      ''Content-Encoding'': ''gzip'',
    });
    rs.pipe(gzip).pipe(res);
  })
  .listen(3000, () => {
    console.log(''server start'');
  });
```

### 2.5 服务端字符串gzip压缩

代码跟前面例子大同小异。这里采用了 **zlib.gzipSync(str)** 对字符串进行gzip压缩。

```javascript
var http = require(''http'');
var zlib = require(''zlib'');

var responseText = ''hello world'';

var server = http.createServer(function(req, res){
    var acceptEncoding = req.headers[''accept-encoding''];
    if(acceptEncoding.indexOf(''gzip'')!=-1){
        res.writeHead(200, {
            ''content-encoding'': ''gzip''
        });
        res.end(zlib.gzipSync(responseText) );
    }else{
        res.end(responseText);
    }

});

server.listen(''3000'');
```

## 3.数据加密模块 crypto

crypto模块的目的是为了提供通用的加密和哈希算法。用纯JavaScript代码实现这些功能不是不可能，但速度会非常慢。Nodejs用C/C++实现这些算法后，通过cypto这个模块暴露为JavaScript接口，这样用起来方便，运行速度也快。

### 3.1 hash例子

hash.digest([encoding])：计算摘要。encoding可以是`hex`、`latin1`或者`base64`。如果声明了encoding，那么返回字符串。否则，返回Buffer实例。注意，调用hash.digest()后，hash对象就作废了，再次调用就会出错。

hash.update(data[, input_encoding])：input_encoding可以是`utf8`、`ascii`或者`latin1`。如果data是字符串，且没有指定 input_encoding，则默认是`utf8`。注意，hash.update()方法可以调用多次。

```js
var crypto = require(''crypto'');
var fs = require(''fs'');

var content = fs.readFileSync(''./test.txt'', {encoding: ''utf8''});
var hash = crypto.createHash(''sha256'');
var output;

hash.update(content);

output = hash.digest(''hex''); 

console.log(output);
// 输出内容为：
// b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9
```

也可以这样：

```js
var crypto = require(''crypto'');
var fs = require(''fs'');

var input = fs.createReadStream(''./test.txt'', {encoding: ''utf8''});
var hash = crypto.createHash(''sha256'');

hash.setEncoding(''hex'');

input.pipe(hash).pipe(process.stdout)

// 输出内容为：
// b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9
```

hash.digest()后，再次调用digest()或者update()

```js
var crypto = require(''crypto'');
var fs = require(''fs'');

var content = fs.readFileSync(''./test.txt'', {encoding: ''utf8''});
var hash = crypto.createHash(''sha256'');
var output;

hash.update(content);
hash.digest(''hex''); 

// 报错：Error: Digest already called
hash.update(content);

// 报错：Error: Digest already called
hash.digest(''hex'');
```

### 3.2 HMAC例子

HMAC的全称是Hash-based Message Authentication Code，也即在hash的加盐运算。

具体到使用的话，跟hash模块差不多，选定hash算法，指定“盐”即可。

例子1：

```js
var crypto = require(''crypto'');
var fs = require(''fs'');

var secret = ''secret'';
var hmac = crypto.createHmac(''sha256'', secret);
var input = fs.readFileSync(''./test.txt'', {encoding: ''utf8''});

hmac.update(input);

console.log( hmac.digest(''hex'') );
// 输出：
// 734cc62f32841568f45715aeb9f4d7891324e6d948e4c6c60c0621cdac48623a
```

例子2：

```js
var crypto = require(''crypto'');
var fs = require(''fs'');

var secret = ''secret'';
var hmac = crypto.createHmac(''sha256'', secret);
var input = fs.createReadStream(''./test.txt'', {encoding: ''utf8''});

hmac.setEncoding(''hex'');

input.pipe(hmac).pipe(process.stdout)
// 输出：
// 734cc62f32841568f45715aeb9f4d7891324e6d948e4c6c60c0621cdac48623a
```

### 3.3 MD5例子

MD5（Message-Digest Algorithm）是计算机安全领域广泛使用的散列函数（又称哈希算法、摘要算法），主要用来确保消息的完整和一致性。常见的应用场景有密码保护、下载文件校验等。

**特点**

1. 运算速度快：对`jquery.js`求md5值，57254个字符，耗时1.907ms
2. 输出长度固定：输入长度不固定，输出长度固定（128位）。
3. 运算不可逆：已知运算结果的情况下，无法通过通过逆运算得到原始字符串。
4. 高度离散：输入的微小变化，可导致运算结果差异巨大。
5. 弱碰撞性：不同输入的散列值可能相同。

**应用场景**

1. 文件完整性校验：比如从网上下载一个软件，一般网站都会将软件的md5值附在网页上，用户下载完软件后，可对下载到本地的软件进行md5运算，然后跟网站上的md5值进行对比，确保下载的软件是完整的（或正确的）
2. 密码保护：将md5后的密码保存到数据库，而不是保存明文密码，避免拖库等事件发生后，明文密码外泄。
3. 防篡改：比如数字证书的防篡改，就用到了摘要算法。（当然还要结合数字签名等手段）

```javascript
var crypto = require(''crypto'');
var md5 = crypto.createHash(''md5'');

var result = md5.update(''a'').digest(''hex'');

// 输出：0cc175b9c0f1b6a831c399e269772661
console.log(result);
```

### 3.4 例子：密码保护

前面提到，将明文密码保存到数据库是很不安全的，最不济也要进行md5后进行保存。比如用户密码是`123456`，md5运行后，得到`输出：e10adc3949ba59abbe56e057f20f883e`。

这样至少有两个好处：

1. 防内部攻击：网站主人也不知道用户的明文密码，避免网站主人拿着用户明文密码干坏事。
2. 防外部攻击：如网站被黑客入侵，黑客也只能拿到md5后的密码，而不是用户的明文密码。

示例代码如下：

```javascript
var crypto = require(''crypto'');

function cryptPwd(password) {
    var md5 = crypto.createHash(''md5'');
    return md5.update(password).digest(''hex'');
}

var password = ''123456'';
var cryptedPassword = cryptPwd(password);

console.log(cryptedPassword);
// 输出：e10adc3949ba59abbe56e057f20f883e
```

**单纯对密码进行md5不安全**

前面提到，通过对用户密码进行md5运算来提高安全性。但实际上，这样的安全性是很差的，为什么呢？

稍微修改下上面的例子，可能你就明白了。相同的明文密码，md5值也是相同的。

```javascript
var crypto = require(''crypto'');

function cryptPwd(password) {
    var md5 = crypto.createHash(''md5'');
    return md5.update(password).digest(''hex'');
}

var password = ''123456'';

console.log( cryptPwd(password) );
// 输出：e10adc3949ba59abbe56e057f20f883e

console.log( cryptPwd(password) );
// 输出：e10adc3949ba59abbe56e057f20f883e
```

也就是说，当攻击者知道算法是md5，且数据库里存储的密码值为`e10adc3949ba59abbe56e057f20f883e`时，理论上可以可以猜到，用户的明文密码就是`123456`。

事实上，彩虹表就是这么进行暴力破解的：事先将常见明文密码的md5值运算好存起来，然后跟网站数据库里存储的密码进行匹配，就能够快速找到用户的明文密码。（这里不探究具体细节）

那么，有什么办法可以进一步提升安全性呢？答案是：密码加盐。

**密码加盐**

“加盐”这个词看上去很玄乎，其实原理很简单，就是在密码特定位置插入特定字符串后，再对修改后的字符串进行md5运算。

例子如下。同样的密码，当“盐”值不一样时，md5值的差异非常大。通过密码加盐，可以防止最初级的暴力破解，如果攻击者事先不知道”盐“值，破解的难度就会非常大。

```javascript
var crypto = require(''crypto'');

function cryptPwd(password, salt) {
    // 密码“加盐”
    var saltPassword = password + '':'' + salt;
    console.log(''原始密码：%s'', password);
    console.log(''加盐后的密码：%s'', saltPassword);

    // 加盐密码的md5值
    var md5 = crypto.createHash(''md5'');
    var result = md5.update(saltPassword).digest(''hex'');
    console.log(''加盐密码的md5值：%s'', result);
}

cryptPwd(''123456'', ''abc'');
// 输出：
// 原始密码：123456
// 加盐后的密码：123456:abc
// 加盐密码的md5值：51011af1892f59e74baf61f3d4389092

cryptPwd(''123456'', ''bcd'');
// 输出：
// 原始密码：123456
// 加盐后的密码：123456:bcd
// 加盐密码的md5值：55a95bcb6bfbaef6906dbbd264ab4531
```', 'https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg@master/blog/coverImage/33f6be0e-f157-4700-b9d6-0a25ce9eea87.png', 1, 0, 0, '2026-03-03 16:09:58', '2026-03-03 16:55:13')
ON CONFLICT DO NOTHING;

INSERT INTO "articles" ("id", "user_id", "category_id", "title", "summary", "content", "cover_image", "view_count", "favorite_count", "comment_count", "created_at", "updated_at") VALUES
  (11, 1, 3, 'Nginx基本介绍和使用', '本文从 Nginx 核心功能、安装配置、反向代理、负载均衡、静态资源服务等基础用法入手，清晰讲解其工作原理与常用场景，帮助新手快速掌握高性能 Web 服务器的部署与使用。', '## 01Nginx的安装和启动

### 1.Nginx的介绍

Nginx (engine x) 是一个高性能的HTTP和反向代理web服务器，同时也提供了 IMAP/POP3/SMTP服务。Nginx是由伊戈尔·赛索耶夫为俄罗斯访问量第二的 Rambler.ru站点（俄文：Рамблер）开发的，第一个公开版本0.1.0发布于2004 年10月4日。

其将源代码以类BSD许可证的形式发布，因它的稳定性、丰富的功能集、简单的配 置文件和低系统资源的消耗而闻名。2011年6月1日，nginx 1.0.4发布。 Nginx是一款轻量级的Web 服务器/反向代理服务器及电子邮件（IMAP/POP3） 代理服务器，在BSD-like 协议下发行。其特点是占有内存少，并发能力强，事实 上nginx的并发能力在同类型的网页服务器中表现较好，中国大陆使用nginx网站 用户有：百度、京东、新浪、网易、腾讯、淘宝等。

### 2.版本区别

常用版本分为四大阵营

[Nginx开源版](http://nginx.org/) http://nginx.org/

[Nginx plus 商业版](https://www.nginx.com) https://www.nginx.com

[openresty](http://openresty.org/cn/) http://openresty.org/cn/

[Tengine ](http://tengine.taobao.org/) http://tengine.taobao.org/

### 3.Centos安装

链接: https://pan.baidu.com/s/15KT0845iAEiEz6-NTYUNiA?pwd=qn7d 提取码: qn7d

**安装完后需要配置静态ip**

1. 修改配置网卡配置文件
   `vi /etc/sysconfig/network-scripts/ifcfg-ens33`
   ![image-20220815204909611](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031612587.png)
   ![image-20220815204852826](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031612957.png)

   ​ 一些公网DNS服务器

   ```tex
   #阿里
   223.5.5.5
   223.6.6.6
   #腾讯
   119.29.29.29
   182.254.118.118
   #百度
   180.76.76.76
   #114 DNS
   114.114.114.114
   114.114.115.115
   #谷歌
   8.8.8.8
   8.8.4.4
   ```

2. 重启网络服务

   ```bash
   三种方法
   1.service network restart
   2.systemctl restart network
   下面这时Centos8的方法
   3.nmcli c reload
   nmcli c up ens160
   ```

3. 然后使用`ifconfig`或者`ip addr`来查看是否修改成功

### 4.Nginx开源版安装

将安装包`nginx-1.21.6.tar.gz`放到linux操作系统用户根目录下，使用tar zxvf安装，命令：`tar zxvf nginx-1.21.6.tar.gz` 。

**然后进入到nginx安装文件夹目录**

![image-20220823105625223](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031612177.png)

安装指令：

```css
 ./configure --prefix=/usr/local/nginx
```

安装到`usr/local/nginx`路径下

安装成功页面

![image-20220823105715862](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031613189.png)

**但遇到报错，需要安装以下环境**

安装Nginx需要C语言编译器等。。

安装 `gcc yum install -y gcc`

安装perl库 `yum install -y pcre pcre-devel  `

安装zlib库 `yum install -y zlib zlib-devel  `

接下来依次执行

```css
make
make install
```

**查看 /usr/local目录，确定安装成功**

![image-20220823105922400](https://i0.hdslb.com/bfs/album/f35e5c909f51bb8de5ee12e837f6dd9236510cdf.png)

### 5.启动Nginx

**放行Nginx，端口号：80**

```bash
 firewall-cmd --zone=public --add-port=80/tcp --permanent
```

**重启防火墙**

```bash
 firewall-cmd --reload
```

> **CentOS 7.0默认使用的是firewall作为防火墙**
>
> 1. 查看防火墙状态
>
>    firewall-cmd --state
>
> 2. 停止firewall
>
>    systemctl stop firewalld.service
>
> 3. 禁止firewall开机启动
>
>    systemctl disable firewalld.service
>
> 4. 放行端口
>
>    firewall-cmd --zone=public --add-port=80/tcp --permanent
>
> 5. 重启防火墙
>
>    firewall-cmd --reload

**然后进入安装好的目录 `/usr/local/nginx/sbin  `**

```bash
./nginx					    ## 启动
./nginx -s stop			 	#快速停止
./nginx -s quit 			#优雅关闭，在退出前完成已经接受的连接请求
./nginx -s reload 			#重新加载配置
```

**启动Nginx `./nginx`**

**访问服务器ip**

![image-20220823110253824](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031613413.png)

### 6.安装成系统服务，开机自启

在如下位置创建服务脚本nginx.service

`vi /usr/lib/systemd/system/nginx.service `

服务脚本内容如下(注意路径要对应，这里的路径是/usr/local/nginx/sbin)：

```css
[Unit]
Description=nginx - web server
After=network.target remote-fs.target nss-lookup.target
[Service]
Type=forking
PIDFile=/usr/local/nginx/logs/nginx.pid
ExecStartPre=/usr/local/nginx/sbin/nginx -t -c /usr/local/nginx/conf/nginx.conf
ExecStart=/usr/local/nginx/sbin/nginx -c /usr/local/nginx/conf/nginx.conf
ExecReload=/usr/local/nginx/sbin/nginx -s reload
ExecStop=/usr/local/nginx/sbin/nginx -s stop
ExecQuit=/usr/local/nginx/sbin/nginx -s quit
PrivateTmp=true
[Install]
WantedBy=multi-user.target
```

重新加载系统服务

```css
systemctl daemon-reload
```

使用系统启动服务之前，建议先把之前启动的关闭，否则可能有冲突

在`/usr/local/nginx/sbin`目录下

```css
./nginx -s stop
```

启动服务

```css
systemctl start nginx.service
```

![image-20220823110653960](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031613382.png)

重新启动nginx服务

```css
systemctl reload nginx
```

开机启动

```css
systemctl enable nginx.service
```

测试，访问http://192.168.2.100：

## 02 【Nginx的目录介绍】

### 1.Nginx目录结构

![image-20220823111154881](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031615251.png)

```css
[root@localhost ~]# tree /usr/local/nginx
/usr/local/nginx
├── client_body_temp                 # POST 大文件暂存目录
├── conf                             # Nginx所有配置文件的目录
│   ├── fastcgi.conf                 # fastcgi相关参数的配置文件
│   ├── fastcgi.conf.default         # fastcgi.conf的原始备份文件
│   ├── fastcgi_params               # fastcgi的参数文件
│   ├── fastcgi_params.default
│   ├── koi-utf
│   ├── koi-win
│   ├── mime.types                   # 媒体类型
│   ├── mime.types.default
│   ├── nginx.conf                   #这是Nginx默认的主配置文件，日常使用和修改的文件
│   ├── nginx.conf.default
│   ├── scgi_params                  # scgi相关参数文件
│   ├── scgi_params.default
│   ├── uwsgi_params                 # uwsgi相关参数文件
│   ├── uwsgi_params.default
│   └── win-utf
├── fastcgi_temp                     # fastcgi临时数据目录
├── html                             # Nginx默认站点目录
│   ├── 50x.html                     # 错误页面优雅替代显示文件，例如出现502错误时会调用此页面
│   └── index.html                   # 默认的首页文件
├── logs                             # Nginx日志目录
│   ├── access.log                   # 访问日志文件
│   ├── error.log                    # 错误日志文件
│   └── nginx.pid                    # pid文件，Nginx进程启动后，会把所有进程的ID号写到此文件
├── proxy_temp                       # 临时目录
├── sbin                             # Nginx 可执行文件目录
│   └── nginx                        # Nginx 二进制可执行程序
├── scgi_temp                        # 临时目录
└── uwsgi_temp                       # 临时目录
```

其中这几个文件夹在刚安装后是没有的，主要用来存放运行过程中的临时文件

client_body_temp fastcgi_temp proxy_temp scgi_temp

主要的目录是conf,html,log及sbin。

- conf目录放的是核心配置文件

- html目录放的是静态页面：

  ![image-20220823111330446](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031615266.png)

50x.html是发生错误展示的页面，index.html是默认的访问页面。可以在该目录下新建html，然后在浏览器中访问，例如在该目录下新建hello.html，内容是hello，然后访问：http://192.168.2.100/hello.html，结果如下：

![image-20220823111448251](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031616647.png)

- logs文件夹用于存放日志信息：

  ![image-20220823111537888](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031616808.png)error.log存放出错的信息，nginx.pid存放的是当前nginx的pid。

- sbin存放的是可执行文件，可以用 ./nginx启动nginx：
  ![image-20220823111610620](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031616726.png)

### 2.Nginx基本运行原理

![image-20220823111631721](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031616685.png)

Nginx的进程是使用经典的「Master-Worker」模型,Nginx在启动后，会有一个master进程和多个worker进程。master进程主要用来管理worker进程，包含：接收来自外界的信号，向各worker进程发送信号，监控worker进程的运行状态，当worker进程退出后(异常情况下)，会自动重新启动新的worker进程。worker进程主要处理基本的网络事件，多个worker进程之间是对等的，他们同等竞争来自客户端的请求，各进程互相之间是独立的。一个请求，只可能在一个worker进程中处理，一个worker进程，不可能处理其它进程的请求。worker进程的个数是可以设置的，一般会设置与机器cpu核数一致，这里面的原因与nginx的进程模型以及事件处理模型是分不开的。

### 3.Nginx的基本配置文件

Nginx的默认配置文件是nginx.conf

![image-20220823111744359](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031616301.png)

> 有一个文件是`nginx.conf.default`，那个就是`nginx.conf`初始内容，出了问题可以对照着找问题。

`nginx.cong`去掉注释的简单版如下：

```php
worker_processes  1; #允许进程数量，建议设置为cpu核心数或者auto自动检测，注意Windows服务器上虽然可以启动多个processes，但是实际只会用其中一个

events {
    #单个进程最大连接数（最大连接数=连接数*进程数）
    #根据硬件调整，和前面工作进程配合起来用，尽量大，但是别把cpu跑到100%就行。
    worker_connections  1024;
}


http {
    #文件扩展名与文件类型映射表(是conf目录下的一个文件)
    include       mime.types;
    #默认文件类型，如果mime.types预先定义的类型没匹配上，默认使用二进制流的方式传输
    default_type  application/octet-stream;

    #sendfile指令指定nginx是否调用sendfile 函数（zero copy 方式）来输出文件，对于普通应用，必须设为on。如果用来进行下载等应用磁盘IO重负载应用，可设置为off，以平衡磁盘与网络IO处理速度。
    sendfile        on;

     #长连接超时时间，单位是秒
    keepalive_timeout  65;

 #虚拟主机的配置
    server {
    #监听端口
        listen       80;
        #域名，可以有多个，用空格隔开
        server_name  localhost;

	#配置根目录以及默认页面
        location / {
            # 文件根目录(这里是以nginx文件夹为根目录)
            root   html;
            #默认页名称
            index  index.html index.htm;
        }

	#出错页面配置
        error_page   500 502 503 504  /50x.html;
        #/50x.html文件所在位置
        location = /50x.html {
            root   html;
        }

    }

}
```

- **worker_processes**

worker_processes 1; 默认为1，表示开启一个业务进程

- **worker_connections**

worker_connections 1024; 单个业务进程可接受连接数

- **include mime.types;**

include mime.types; 引入http mime类型

- **default_type application/octet-stream;**

default_type application/octet-stream; 如果mime类型没匹配上，默认使用二进制流的方式传输。

- **sendfile on;**

sendfile on; 使用linux的 sendfile(socket, file, len) 高效网络传输，也就是数据0拷贝。
未开启sendfile

![image-20220823112052472](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031616603.png)

开启后

![image-20220823112108345](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031617460.png)

- **keepalive_timeout 65;**

keepalive_timeout 65; ，保持连接，超时时间。

- **server**

![image-20220823112140071](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031617423.png)

## 03 【Nginx虚拟主机和域名解析】

虚拟主机使用特殊的软硬件技术，把一台运行在因特网上的服务器主机分成一台台“虚拟”的主机，每一台虚拟主机都具有独立的域名，具有完整的Internet服务器（WWW、FTP、Email等）功能，虚拟主机之间完全独立，并可由用户自行管理，在外界看来，每一台虚拟主机和一台独立的主机完全一样。

域名解析就是域名到IP地址的转换过程，IP地址是网路上标识站点的数字地址，为了简单好记，采用域名来代替ip地址标识站点地址，域名的解析工作由DNS服务器完成。

### 1.域名、dns、ip地址的关系

- 域名是相对网站来说的，IP是相对网络来说的。当输入一个域名的时候，网页是如何做出反应的？

输入域名---->域名解析服务器（dns）解析成ip地址—>访问IP地址—>完成访问的内容—>返回信息。

- Internet上的计算机IP是唯一的，一个IP地址对应一个计算机。

一台计算机上面可以有很多个服务，也就是一个ip地址对应了很多个域名，即一个计算机上有很多网站。

**IP地址和DNS地址的区别**

IP地址是指单个主机的唯一IP地址，而DNS服务器地址是用于域名解析的地址。

一个是私网地址，一个是公网地址；

一个作为主机的逻辑标志，一个作为域名解析服务器的访问地址。

**IP地址**

IP，就是Internet Protocol的缩写，是一种通信协议，我们用的因特网基本是IP网组成的。

IP地址就是因特网上的某个设备的一个编号。

IP地址一般由网络号，主机号，掩码来组成。

IP网络上有很多路由器，路由器之间转发、通信都是只认这个IP地址，类似什么哪？就好像你寄包裹，你的写上发件人地址，你的姓名，收件人地址，收件人姓名。

这个发件人地址就是你电脑的IP的网络号，你的姓名就是你的主机号。

收件人的地址就是你要访问的IP的网络号，收件人的姓名就是访问IP的主机号。

现在还有了更复杂的IPV6,还有IPV9。

**DNS是什么？**

我们访问因特网必须知道对端的IP地址，可是我们访问网站一般只知道域名啊，怎么办？

这时候DNS就有用处了，电脑先访问DNS服务器，查找域名对应的IP,于是，你的电脑就知道要发包到IP地址了。

### 2.http协议

HTTP是一个应用层协议，由请求和响应构成，是一个标准的客户端服务器模型。HTTP是一个无状态的协议。

HTTP协议通常承载于TCP协议之上，有时也承载于TLS或SSL协议层之上，这个时候，就成了我们常说的HTTPS。如下图所示：

![image-20220823112632146](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031619214.png)

客户端与服务器的数据交互的流程：

1）首先客户机与服务器需要建立TCP连接。只要单击某个超级链接，HTTP的工作开始，下图是TCP连接流程。

![image-20220823112651941](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031620208.png)

2）建立连接后，客户机发送一个请求给服务器，请求方式的格式为：统一资源标识符（URL）、协议版本号，后边是MIME信息包括请求修饰符、客户机信息和可能的内容。

3）服务器接到请求后，给予相应的响应信息，其格式为一个状态行，包括信息的协议版本号、一个成功或错误的代码，后边是MIME信息包括服务器信息、实体信息和可能的内容，例如返回一个HTML的文本。

4）客户端接收服务器所返回的信息通过浏览器显示在用户的显示屏上，然后客户机与服务器断开连接。如果在以上过程中的某一步出现错误，那么产生错误的信息将返回到客户端，有显示屏输出。对于用户来说，这些过程是由HTTP自己完成的，用户只要用鼠标点击，等待信息显示就可以了。

### 3.虚拟主机原理

虚拟主机是为了在同一台物理机器上运行多个不同的网站，提高资源利用率引入的技术。

一般的web服务器一个ip地址的80端口只能正确对应一个网站。web服务器在不使用多个ip地址和端口的情况下，如果需要支持多个相对独立的网站就需要一种机制来分辨同一个ip地址上的不同网站的请求，这就出现了主机头绑定的方法。简单的说就是，将不同的网站空间对应不同的域名，以连接请求中的域名字段来分发和应答正确的对应空间的文件执行结果。举个例子来说，一台服务器ip地址为192.168.8.101，有两个域名和对应的空间在这台服务器上，使用的都是192.168.8.101的80端口来提供服务。如果只是简单的将两个域名A和B的域名记录解析到这个ip地址，那么web服务器在收到任何请求时反馈的都会是同一个网站的信息，这显然达不到要求。接下来我们使用主机头绑定域名A和B到他们对应的空间文件夹C和D。当含有域名A的web请求信息到达192.168.8.101时，web服务器将执行它对应的空间C中的首页文件，并返回给客户端，含有域名B的web请求信息同理，web服务器将执行它对应的空间D中的首页文件，并返回给客户端，所以在使用主机头绑定功能后就不能使用ip地址访问其上的任何网站了，因为请求信息中不存在域名信息，所以会出错。

### 4.使用host文件解析域名

![image-20230805180808945](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031620667.png)

修改完成后，访问虚拟机的ip解析的域名

![image-20230805180856460](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031620337.png)

> 还可以通过域名解析 然后连接到内网
>
> 我们在阿里云的dns域名解析上面添加添加了我们域名和内网ip的对应关系，仅仅只是对应关系，所以我们ping域名可以解析成我们的内网ip，由于终端与对应机器在同一局域网所以能通，你换个不在同一内网的不行

### 5.虚拟主机域名配置

在根目录的`www`目录下创建文件夹`test`，里面在创建两个文件夹`test1`和`test2`，分别创建`index.html`：

![image-20230805181232579](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031620674.png)

使用腾讯云`DNSPod`添加域名解析记录：

![image-20230805181614222](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031620789.png)

修改`nginx.conf`：

```bash
      server {
        listen 80;
        server_name test1.dselegent.icu;
        location /
        {
           root /www/test/test1;
           index index.html index.htm;
        }
      }

        server {
        listen 80;
        server_name test2.dselegent.icu;
        location /
        {
           root /www/test/test2;
           index index.html index.htm;
        }
      }
```

重新加载服务：`systemctl reload nginx`。

结果：

![image-20230805181750749](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031620932.png)

![image-20230805181805077](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031620552.png)

**注意：**

虚拟主机技术server中，相同的主机端口号会报错。

可以这样配置：

- listen 80; server_name www.website.com;
- listen 88; server_name qqq.website.com;

两者组合起来不重复就可以了。

### 6.泛域名

所谓“泛域名解析”是指：利用通配符\* （星号）来做次级域名以实现所有的次级域名均指向同一IP地址。

好处：

1.可以让域名支持无限的子域名(这也是泛域名解析最大的用途)。

2.防止用户错误输入导致的网站不能访问的问题

3.可以让直接输入网址登陆网站的用户输入简洁的网址即可访问网站

泛域名在实际使用中作用是非常广泛的，比如实现无限二级域名功能，提供免费的url转发，在IDC部门实现自动分配免费网址，在大型企业中实现网址分类管理等等，都发挥了巨大的作用。

在腾讯云的域名配置如下：

![image-20230805183845203](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031621764.png)

### 7.域名解析规则

我们可以在同一个`server_name`中配置多个域名

> 此处所有配置都是指的nginx配置。

**完整匹配**
server中可以配置多个域名，例如：

`server_name  test1.dselegent.icu  test2.dselegent.icu;`

**通配符匹配**
使用通配符的方式如下：

`server_name  *.dselegent.icu;`

需要注意的是完整匹配的优先级大于通配符匹配和正则匹配。

**通配符结束匹配**
使用通配符结束匹配的方式如下：

`server_name  www.dselegent.*;`

**正则匹配**

采用正则的匹配方式如下:

`server_name  ~^[0-9]+\.dselegent\.icu$`

访问:`123456.dselegent.icu`

正则匹配格式，必须以`~`开头，比如：`server_name ~^www\d+\.example\.net$;`。如果开头没有~，则nginx认为是精确匹配。在逻辑上，需要添加^和$锚定符号。注意，正则匹配格式中.为正则元字符，如果需要匹配.，则需要反斜线转义。如果正则匹配中含有{和}则需要双引号引用起来，避免nginx报错，如果没有加双引号，则nginx会报如下错误：`directive "server_name" is not terminated by ";" in ...`。

**匹配顺序**

```css
1. 精确的名字
2. 以*号开头的最长通配符名称，例如 *.example.org
3. 以*号结尾的最长通配符名称，例如 mail.*
4. 第一个匹配的正则表达式（在配置文件中出现的顺序）
```

## 04 【Nginx反向代理和负载均衡】

### 1.反向代理和正向代理

#### 1.1 反向代理

描述:反向代理是指以代理服务器来接受连接请求，然后将请求转发给内部网络上的服务器，并将从服务器上得到的结果返回给请求连接的客户端，此时代理服务器对外就表现为一个反向代理服务器,而且整个过程对于客户端而言是透明的。

![image-20220823114417662](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031622786.png)

#### 1.2 正向代理

描述:正向代理意思是一个位于客户端和原始服务器(origin server)之间的服务器，为了从原始服务器取得内容，客户端向代理发送一个请求并指定目标(原始服务器)，然后由代理向原始服务器转交请求并将获得的内容返回给客户端。

简单的说类似于采用VPN来访问google:

![image-20220823114523751](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031622960.png)

区别正向代理、反向

都是站在客户端的角度，看代理服务器是帮客户端代理，还是帮服务端代理

### 2. 使用proyx_pass进行代理配置

浏览器访问`虚拟机ip(比如：http://test1.dselegent.icu/)`就会跳转到 http://www.bilibili.com，同时域名没有变化（不支持https）

```bash
    server {
        listen 80;
        server_name test1.dselegent.icu;
        location /
        {
          proxy_pass http://www.bilibili.com;
        }
      }
```

### 3.负载均衡

描述：负载均衡也是Nginx常用的一个功能。简单而言就是当有2台或以上服务器时，根据规则随机的将请求分发到指定的服务器上处理，负载均衡配置一般都需要同时配置反向代理，通过反向代理跳转到负载均衡。

而Nginx目前支持自带3种负载均衡策略还有2种常用的第三方策略。

![image-20220824135958921](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031622483.png)

### 4.基于反向代理的负载均衡器

克隆两个centos，ip分别设为192.168.8.102，192.168.8.103（网段要用自己的电脑对应）

修改静态ip
![image-20220824140153742](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031622694.png)

![image-20220824140209449](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031622751.png)

重启网络服务：

![image-20220824140220392](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031623330.png)

另一个虚拟机的配置也是一样。配置好虚拟机之后,配置nginx.conf

102的nginx.cfg

```bash
worker_processes  1;


events {
    worker_connections  1024;
}


http {
    include       mime.types;
    default_type  application/octet-stream;

    sendfile        on;

    keepalive_timeout  65;


    server {
        listen       80;
        server_name  localhost;

        location / {
            root   html;
            index  index.html index.htm;
        }

        #error_page  404              /404.html;

        # redirect server error pages to the static page /50x.html
        #
        error_page   500 502 503 504  /50x.html;
        location = /50x.html {
            root   html;
        }
}
```

102的nginx在html目录下的index.html文件

```html
<!DOCTYPE html>
<html>
<head>
<title>Welcome to nginx!</title>
<style>
html { color-scheme: light dark; }
body { width: 35em; margin: 0 auto;
font-family: Tahoma, Verdana, Arial, sans-serif; }
</style>
</head>
<body>
<h1>I am from 192.168.8.102</h1>
</body>
</html>
```

103的nginx.cfg

```bash
worker_processes  1;


events {
    worker_connections  1024;
}


http {
    include       mime.types;
    default_type  application/octet-stream;

    sendfile        on;

    keepalive_timeout  65;


    server {
        listen       80;
        server_name  localhost;

        location / {
            root   html;
            index  index.html index.htm;
        }

        #error_page  404              /404.html;

        # redirect server error pages to the static page /50x.html
        #
        error_page   500 502 503 504  /50x.html;
        location = /50x.html {
            root   html;
        }
}
```

103的nginx在html目录下的index.html文件

```html
<!DOCTYPE html>
<html>
<head>
<title>Welcome to nginx!</title>
<style>
html { color-scheme: light dark; }
body { width: 35em; margin: 0 auto;
font-family: Tahoma, Verdana, Arial, sans-serif; }
</style>
</head>
<body>
<h1>I am from 192.168.8.103</h1>
</body>
</html>
```

测试：

访问http://192.168.8.102/

![image-20220824140501399](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031623018.png)

访问http://192.168.8.103/

![image-20220824140511723](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031623355.png)

将101代理到102

101的nginx.conf

```bash
worker_processes  1; #允许进程数量，建议设置为cpu核心数或者auto自动检测，注意Windows服务器上虽然可以启动多个processes，但是实际只会用其中一个

events {
    #单个进程最大连接数（最大连接数=连接数*进程数）
    #根据硬件调整，和前面工作进程配合起来用，尽量大，但是别把cpu跑到100%就行。
    worker_connections  1024;
}


http {
    #文件扩展名与文件类型映射表(是conf目录下的一个文件)
    include       mime.types;
    #默认文件类型，如果mime.types预先定义的类型没匹配上，默认使用二进制流的方式传输
    default_type  application/octet-stream;

    #sendfile指令指定nginx是否调用sendfile 函数（zero copy 方式）来输出文件，对于普通应用，必须设为on。如果用来进行下载等应用磁盘IO重负载应用，可设置为off，以平衡磁盘与网络IO处理速度。
    sendfile        on;

     #长连接超时时间，单位是秒
    keepalive_timeout  65;

 #虚拟主机的配置
    server {
    #监听端口
        listen       80;
        #域名，可以有多个，用空格隔开
        server_name  test80.xzj520520.cn;

	#配置根目录以及默认页面
        location / {
            proxy_pass http://192.168.8.102;
            # root   /www/test80;
            # index  index.html index.htm;
        }

	#出错页面配置
        error_page   500 502 503 504  /50x.html;
        #/50x.html文件所在位置
        location = /50x.html {
            root   html;
        }

    }
}

```

测试，访问192.168.8.101

![image-20220824140622198](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031623081.png)

配置101的负载均衡（轮询模式）

![image-20220824140640967](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031623845.png)

```bash
...
http {

#定义一组服务器
upstream httpds{
    server 192.168.8.102:80;
    server 192.168.8.103:80;
}
...
 #虚拟主机的配置
    server {
    #监听端口
        listen       80;
        #域名，可以有多个，用空格隔开
        server_name  test80.xzj520520.cn;

	#配置根目录以及默认页面
        location / {
            proxy_pass http://httpds;
        }

    }
}
```

测试：

多次访问http://192.168.8.101/发现102和103被交替访问

![image-20220824140744772](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031623762.png)

![image-20220824140751527](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031623182.png)

### 5.负载均衡策略和调度算法

**负载均衡策略**

- weight：权重

- down : 当前server暂不参与负载均衡
- backup : 预留的备份服务器； 其它所有的非backup机器down或者忙的时候，请求backup机器。
- max_fails : 请求失败次数限制
- fail_timeout : 经过max_fails后服务暂停时间
- max_conns : 限制最大的连接数

**负载均衡调度算法**

- 轮询:默认算法按时间顺序逐一分配到不同的后端服务器;
- 加权轮询:Weight值越大，分配到访问几率越高;

**其他负载调度算法（不常用）**

- ip_hash
  根据客户端的ip地址转发同一台服务器，可以保持会话，但是很少用这种方式去保持会话，例如我们当前正在使用wifi访问，当切换成手机信号访问时，会话就不保持了。
- least_conn
  最少连接访问，优先访问连接最少的那一台服务器，这种方式也很少使用，因为连接少，可能是由于该服务器配置较低，刚开始赋予的权重较低。
- url_hash（需要第三方插件）
  根据用户访问的url定向转发请求，不同的url转发到不同的服务器进行处理（定向流量转发）。
- fair（需要第三方插件）
  根据后端服务器响应时间转发请求，这种方式也很少使用，因为容易造成流量倾斜，给某一台服务器压垮。

方式1: 轮询

RR（默认轮询）每个请求按时间顺序逐一分配到不同的后端服务器，如果后端服务器down掉能自动剔除。

```bash
http {

#定义一组服务器
upstream httpds{
    server 192.168.8.102 weight=10;
    server 192.168.8.103 weight=1;
    # server 192.168.8.102 weight=10 down; #down表示不参与负载均衡
    # server 192.168.8.102 weight=10 backup; #backup表示是备用服务器，没有服务器可用的时候使用
}

 #虚拟主机的配置
    server {
    #监听端口
        listen       80;
        #域名，可以有多个，用空格隔开
        server_name  test80.xzj520520.cn;

	#配置根目录以及默认页面
        location / {
            proxy_pass http://httpds;
            # root   /www/test80;
            # index  index.html index.htm;
        }

    }

}
```

测试：

多次访问http://192.168.8.101/发现102访问的次数多余103访问的次数。

方式2：权重

权重指定轮询几率，weight和访问比率成正比，用于后端服务器性能不均的情况。 例如

```bash
...
http {

#定义一组服务器
upstream httpds{
    server 192.168.8.102:80 weight=1;
    server 192.168.8.103:80 weight=9;  #那么10次一般只会有1次会访问到8081，而有9次会访问到8080
}
...
 #虚拟主机的配置
    server {
    #监听端口
        listen       80;
        #域名，可以有多个，用空格隔开
        server_name  test80.xzj520520.cn;

	#配置根目录以及默认页面
        location / {
            proxy_pass http://httpds;
        }

    }
}
```

方式3: ip_hash

ip_hash 会话粘连, 上面的2种方式都有一个问题，那就是下一个请求来的时候请求可能分发到另外一个服务器，当我们的程序不是无状态的时候（采用了session保存数据），这时候就有一个很大的很问题了，比如把登录信息保存到了session中，那么跳转到另外一台服务器的时候就需要重新登录了，所以很多时候我们需要一个客户只访问一个服务器，那么就需要用iphash了，iphash的每个请求按访问ip的hash结果分配，这样每个访客固定访问一个后端服务器，可以解决session的问题。

```bash
...
http {

#定义一组服务器
upstream httpds{
 	ip_hash;
    server 192.168.8.102:80;
    server 192.168.8.103:80;
}
...
 #虚拟主机的配置
    server {
    #监听端口
        listen       80;
        #域名，可以有多个，用空格隔开
        server_name  test80.xzj520520.cn;

	#配置根目录以及默认页面
        location / {
            proxy_pass http://httpds;
        }

    }
}
```

**根据客户端的ip地址转发同一台服务器，可以保持会话，但是很少用这种方式去保持会话，例如我们当前正在使用wifi访问，当切换成手机信号访问时，会话就不保持了。**

方式4：fair

fair（需要第三方插件）按后端服务器 的响应时间来分配请求，响应时间短的优先分配。

```bash
...
http {

#定义一组服务器
upstream httpds{
 	fail;
    server 192.168.8.102:80;
    server 192.168.8.103:80;
}
...
 #虚拟主机的配置
    server {
    #监听端口
        listen       80;
        #域名，可以有多个，用空格隔开
        server_name  test80.xzj520520.cn;

	#配置根目录以及默认页面
        location / {
            proxy_pass http://httpds;
        }

    }
}
```

**根据后端服务器响应时间转发请求，这种方式也很少使用，因为容易造成流量倾斜，给某一台服务器压垮。**

方式5：least_conn

描述: 将请求分配到连接数最少的服务上。

```bash
...
http {

#定义一组服务器
upstream httpds{
 	least_conn;
    server 192.168.8.102:80;
    server 192.168.8.103:80;
}
...
 #虚拟主机的配置
    server {
    #监听端口
        listen       80;
        #域名，可以有多个，用空格隔开
        server_name  test80.xzj520520.cn;

	#配置根目录以及默认页面
        location / {
            proxy_pass http://httpds;
        }

    }
}
```

**最少连接访问，优先访问连接最少的那一台服务器，这种方式也很少使用，因为连接少，可能是由于该服务器配置较低，刚开始赋予的权重较低。**

可以根据实际情况选择使用哪种策略模式,不过fair和url_hash需要安装第三方模块才能使用。

## 05 【动静分离和URLRewrite】

### 1.动静分离介绍

为了提高网站的响应速度，减轻程序服务器（Tomcat，Jboss等）的负载，对于静态资源，如图片、js、css等文件，可以在反向代理服务器中进行缓存，这样浏览器在请求一个静态资源时，代理服务器就可以直接处理，而不用将请求转发给后端服务器。对于用户请求的动态文件，如servlet、jsp，则转发给Tomcat，Jboss服务器处理，这就是动静分离。即动态文件与静态文件的分离。

![image-20220824142500093](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031625126.png)

动静分离可通过location对请求url进行匹配，将网站静态资源（HTML，JavaScript，CSS，img等文件）与后台应用分开部署，提高用户访问静态代码的速度，降低对后台应用访问。通常将静态资源放到nginx中，动态资源转发到tomcat服务器中。

### 2.Nginx动静分离配置

动静分离是让动态网站里的动态网页根据一定规则把不变的资源和经常变的资源区分开来，动静资源做好了拆分以后，我们就可以根据静态资源的特点将其做缓存操作，这就是网站静态化处理的核心思路;

在102这台服务器中的nginx的html目录中放入这样的资源

![image-20220824153311942](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031625947.png)

其中路径引入的方式需要以根路径的方式引入

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="X-UA-Compatible" content="IE=edge" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Document</title>
    <link rel="stylesheet" href="/css/index.css" />
    <script src="/js/index.js"></script>
  </head>
  <body>
    <img src="/img/ds.jpg" />
    <p>我是ds</p>
  </body>
</html>
```

访问：http://192.168.8.102是可以正常看到页面的

![image-20220824153541909](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031625808.png)

我们的101服务器是使用了nginx的，每次访问这些资源都被代理了一次，但其实这些资源是不需要被改变的，这样很浪费性能，所以我们把这些静态资源放在nginx服务器上。

先删除102服务器的静态资源，然后把这些静态资源文件夹移到101的nginx的html目录中

修改101服务器的`nginx.conf`配置文件

```bash
   server {
        listen 80;
        server_name  localhost;
        location / {
            proxy_pass http://192.168.8.101:8080;
        }
        # 所有静态请求都由nginx处理，存放目录为nginx中的html
  					      location ~ .(gif|jpg|jpeg|png|bmp|swf|css|js)$ {
            root html;
        }
    }
```

`location ~ .(gif|jpg|jpeg|png|bmp|swf|css|js)${root html;} `这行的意思是匹配到这些后缀名的文件，就把资源引入的地址指向html目录中，将html文件夹作为这些资源引入的根目录。

- 例1：`/css/index.css`的这个`/`就是相对于html目录中来说的。
- 例2：当我们后缀为gif的时候，Nginx默认会从html中获取到当前请求的动态图文件返回，当然这里的静态文件跟Nginx是同一台服务器，我们也可以在另外一台服务器，然后通过反向代理和负载均衡配置过去就好了，只要搞清楚了最基本的流程，很多配置就很简单了

### 3.location匹配顺序

**常见的Nginx正则表达式**

```bash
^ ：匹配输入字符串的起始位置
$ ：匹配输入字符串的结束位置
* ：匹配前面的字符零次或多次。如“ol*”能匹配“o”及“ol”、“oll”
+ ：匹配前面的字符一次或多次。如“ol+”能匹配“ol”及“oll”、“olll”，但不能匹配“o”
? ：匹配前面的字符零次或一次，例如“do(es)?”能匹配“do”或者“does”，”?”等效于”{0,1}”
. ：匹配除“\n”之外的任何单个字符，若要匹配包括“\n”在内的任意字符，请使用诸如“[.\n]”之类的模式
\ ：将后面接着的字符标记为一个特殊字符或一个原义字符或一个向后引用。如“\n”匹配一个换行符，而“\$”则匹配“$”
\d ：匹配纯数字
{n} ：重复 n 次
{n,} ：重复 n 次或更多次
{n,m} ：重复 n 到 m 次
[] ：定义匹配的字符范围
[c] ：匹配单个字符 c
[a-z] ：匹配 a-z 小写字母的任意一个
[a-zA-Z0-9] ：匹配所有大小写字母或数字
() ：表达式的开始和结束位置
| ：或运算符  //例(js|img|css)
```

**location正则：**

```js
//location大致可以分为三类
精准匹配：location = /{}
一般匹配：location /{}
正则匹配：location ~/{}
//location常用的匹配规则：
= ：进行普通字符精确匹配，也就是完全匹配。
^~ ：表示前缀字符串匹配（不是正则匹配，需要使用字符串），如果匹配成功，则不再匹配其它 location。
~ ：区分大小写的匹配（需要使用正则表达式）。
~* ：不区分大小写的匹配（需要使用正则表达式）。
!~ ：区分大小写的匹配取非（需要使用正则表达式）。
!~* ：不区分大小写的匹配取非（需要使用正则表达式）。
//优先级
首先精确匹配 =
其次前缀匹配 ^~
其次是按文件中顺序的正则匹配 ~或~*
然后匹配不带任何修饰的前缀匹配
最后是交给 / 通用匹配
```

**注意：**

- 精确匹配： `=` ， 后面的表达式中写的是纯字符串
- 字符串匹配： `^~` 和 `无符号匹配` ， 后面的表达式中写的是纯字符串
- 正则匹配： `~` 和 `~*` 和 `!~` 和 `!~*` ， 后面的表达式中写的是正则表达式

**location的说明**

```bash
 (1）location = / {}
=为精确匹配 / ，主机名后面不能带任何字符串，比如访问 / 和 /data，则 / 匹配，/data 不匹配
再比如 location = /abc，则只匹配/abc ，/abc/或 /abcd不匹配。若 location  /abc，则即匹配/abc 、/abcd/ 同时也匹配 /abc/。

（2）location / {}
因为所有的地址都以 / 开头，所以这条规则将匹配到所有请求 比如访问 / 和 /data, 则 / 匹配， /data 也匹配，
但若后面是正则表达式会和最长字符串优先匹配（最长匹配）

（3）location /documents/ {}
匹配任何以 /documents/ 开头的地址，匹配符合以后，还要继续往下搜索其它 location
只有其它 location后面的正则表达式没有匹配到时，才会采用这一条

（4）location /documents/abc {}
匹配任何以 /documents/abc 开头的地址，匹配符合以后，还要继续往下搜索其它 location
只有其它 location后面的正则表达式没有匹配到时，才会采用这一条

（5）location ^~ /images/ {}
匹配任何以 /images/ 开头的地址，匹配符合以后，停止往下搜索正则，采用这一条

（6）location ~* \.(gif|jpg|jpeg)$ {}
匹配所有以 gif、jpg或jpeg 结尾的请求
然而，所有请求 /images/ 下的图片会被 location ^~ /images/ 处理，因为 ^~ 的优先级更高，所以到达不了这一条正则

（7）location /images/abc {}
最长字符匹配到 /images/abc，优先级最低，继续往下搜索其它 location，会发现 ^~ 和 ~ 存在

（8）location ~ /images/abc {}
匹配以/images/abc 开头的，优先级次之，只有去掉 location ^~ /images/ 才会采用这一条

（9）location /images/abc/1.html {}
匹配/images/abc/1.html 文件，如果和正则 ~ /images/abc/1.html 相比，正则优先级更高

优先级总结：
(location =) > (location 完整路径) > (location ^~ 路径) > (location ~,~* 正则顺序) > (location 部分起始路径) > (location /)
```

**location匹配顺序**

- 多个正则location直接按书写顺序匹配，成功后就不会继续往后面匹配
- 普通（非正则）location会一直往下，直到找到匹配度最高的（最大前缀匹配）
- 当普通location与正则location同时存在，如果正则匹配成功,则不会再执行普通匹配
- 所有类型location存在时，“=”匹配 > “^~”匹配 > 正则匹配 > 普通（最大前缀匹配）

实际网站使用中，至少有三个匹配规则定义:

- 第一个必选规则

直接匹配网站根，通过域名访问网站首页比较频繁，使用这个会加速处理，比如说官网。这里是直接转发给后端应用服务器了，也可以是一个静态首页

```js
location = / {
    proxy_pass http://127.0.0.1:8080/;
}
```

- 第二个必选规则

处理静态文件请求，这是nginx作为http服务器的强项,有两种配置模式，目录匹配或后缀匹配,任选其一或搭配使用

```js
location ^~ /static/ {
    root /www/www/static;
}

location ~* \.(html|gif|jpg|jpeg|png|css|js|ico)$ {
    root /www/www/;
}
```

- 第三个规则

通用规则，用来转发动态请求到后端应用服务器

```js
location /api/ {
    proxy_pass http://127.0.0.1:3000/
}
```

### 4.URLRewrite

优点：掩藏真实的url以及url中可能暴露的参数，以及隐藏web使用的编程语言，提高安全性便于搜索引擎收录

缺点：降低效率，影响性能。如果项目是内网使用，比如公司内部软件，则没有必要配置。

```tex
rewrite是实现URL重写的关键指令，根据regex(正则表达式)部分内容，重定向到repacement，结尾是flag标记。

rewrite 	<regex> 	<replacement> 	[flag];
关键字 		正则 				替代内容 			flag标记

```

> 关键字：其中关键字error_log不能改变
>
> 正则：perl兼容正则表达式语句进行规则匹配
>
> 替代内容：将正则匹配的内容替换成replacement
>
> flag标记：rewrite支持的flag标记

> rewrite参数的标签段位置： server,location,if

> flag标记说明：
>
> last #本条规则匹配完成后，继续向下匹配新的location URI规则
>
> break #本条规则匹配完成即终止，不再匹配后面的任何规则
>
> redirect #返回302临时重定向，浏览器地址会显示跳转后的URL地址 (防爬虫)
>
> permanent #返回301永久重定向，浏览器地址栏会显示跳转后的URL地址

配置nginx.conf

![image-20220824161112740](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031625447.png)

这个意思是如果路径是`/index.html?testParms=3`就重写成`/test.html`

![image-20220824161242718](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031625170.png)

也可以用正则表达式的形式：

```bash
rewrite ^/[0-9]+.html$ /index.html?testParam=$1 break;
//$1表示第一个匹配的字符串
```

这是访问`/index.html?testParam=2`

![image-20220824161403358](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031625920.png)

### 5.负载均衡+URLRewrite

![image-20220824161655068](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031625650.png)

上面的操作都是在101服务器上使用反向代理到102服务器展示出来的，如果直接访问102服务器也能访问到，这种事是不应该的，所以要配置一下。

**以下命令都是在102服务器操作**

1. 开启102的防火墙

```
systemctl start firewalld
```

2. 重载规则

```tex
firewall-cmd --reload
```

3. 添加指定端口和ip访问(添加之后记得重新启动防火墙)

```
firewall-cmd --permanent --add-rich-rule="rule family="ipv4" source address="192.168.8.101" port protocol="tcp" port="8080" accept"
```

4. 移除规则

```tex
firewall-cmd --permanent --remove-rich-rule="rule family="ipv4" source address="192.168.8.101" port protocol="tcp" port="8080" accept"
```

5. 查看已配置规则

```
firewall-cmd --list-all
```

6. 重启防火墙

```
firewall-cmd --reload
```

这个时候只有一台服务器102，如果102服务器崩了，那么将无法访问，所以要配置负载均衡。

这时也要用防火墙配置103服务器的规则

```bash
...
http {

#定义一组服务器
upstream httpds{
    server 192.168.8.101:8080 weight=8 down;
    server 192.168.8.103:8080 weight=2 backup;
}
...
 #虚拟主机的配置
    server {
    #监听端口
        listen       80;
        #域名，可以有多个，用空格隔开
        server_name  localhost;

	#配置根目录以及默认页面
        location / {
            proxy_pass http://httpds;
        }

    }
}
```

测试：

现在直接访问http://192.168.8.102/就访问不了了

访问http://192.168.8.101/可以正常访问

访问http://192.168.8.103/可以正常访问

## 06防盗链

## 1.什么是盗链

盗链是指服务提供商自己不提供服务的内容，通过技术手段绕过其它有利益的最终用户界面（如广告），直接在自己的网站上向最终用户提供其它服务提供商的服务内容，骗取最终用户的浏览和点击率。受益者不提供资源或提供很少的资源，而真正的服务提供商却得不到任何的收益。

## 2.nginx防盗链配置

### 2.1 基本使用

为了模拟盗链，在这里让101为服务站点，102为网关服务器，103访问102进行盗链。
`102的nginx.conf`

```bash
http {
    server {
        listen       80;
        server_name  localhost;


        location / {
            proxy_pass http://192.168.8.101:8080;
        }


        location ^~/images/ {
            root   /www/resources;
        }

    }
}
```

`103的nginx.cfg`

```js
http {

    server {
        listen       80;
        server_name  localhost;

        location / {
            proxy_pass http://192.168.8.102;
        }

    }
}
```

访问http://192.168.8.103/：

![image-20220827191924914](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031627952.png)

如果不想被盗链，可以对网关服务器102做如下配置：

```bash
http {

    server {
        listen       80;
        server_name  localhost;


        location / {
            proxy_pass http://192.168.8.101:8080;
        }



        location ^~/images/ {
            valid_referers 192.168.8.102;  #valid_referers 指令，配置是否允许 referer 头部以及允许哪些 referer 访问。192.168.8.102不是ip而是域名（去掉http:// 前缀）
            if ($invalid_referer) {  # 注意这里if后要加空格
                return 403; ## 返回错误码
            }

            root   /www/resources;
        }


    }
}
```

![image-20220827192026082](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031627359.png)

![image-20220827192036001](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031627923.png)

### 2.2 valid_referers解释

可以同时携带多个参数，表示多个 referer 头部都生效。

**参数值**

- none：允许没有 referer 信息的请求访问，即直接通过url访问。
- blocked：请求头Referer字段不为空（即存在Referer），但是值可以为空（值被代理或者防火墙删除了），并且允许refer不以“http://”或“https://”开头，通俗点说就是允许“http://”或"https//"以外的请求。
- server_names：若 referer 中站点域名与 server_name 中本机域名某个匹配，则允许该请求访问
- 其他字符串类型：检测referer与字符串是否匹配，如果匹配则允许访问，可以采用通配符\*
- 正则表达式：若 referer 的值匹配上了正则，就允许访问

**invalid_referer 变量**

- 允许访问时变量值为空
- 不允许访问时变量值为 1

```bash
server {
    server_name referer.test.com;
    listen 80;

    error_log logs/myerror.log debug;
    root html;
    location / {
        valid_referers none server_names
                       *.test.com www.test.org.cn/nginx/;
        if ($invalid_referer) {
                return 403; # 返回错误码
        }
        return 200 ''valid\n'';
    }
}

# none：表示没有 referer 的可以访问
# server_names：表示本机 server_name 也就是 referer.test.com 可以访问
# *.test.com：匹配上了正则的可以访问
# www.test.org.cn/nginx/：该页面发起的请求可以访问

```

### 2.3 配置错误提示页面

**返回错误页面**

在102nginx的html目录中添加403.html

```html
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Error</title>
<style>
html { color-scheme: light dark; }
body { width: 35em; margin: 0 auto;
font-family: Tahoma, Verdana, Arial, sans-serif; }
</style>
</head>
<body>
<h1>An error occurred.</h1>
<p>非法请求.</p>

</body>
</html>
```

`修改nginx.conf`

```bash
http {
    server {
        listen       80;
        server_name  localhost;

        location / {
            proxy_pass http://192.168.8.101:8080;
        }


        location ^~/images/ {
            valid_referers 192.168.8.102 baidu.com;
            if ($invalid_referer) {
                return 403; # 返回错误码
            }

            root   /www/resources;
        }


        error_page   403  /403.html;
        location = /403.html {
            root   html;
        }
        error_page   500 502 503 504  /50x.html;
        location = /50x.html {
            root   html;
        }


    }

}
```

访问http://192.168.8.103/images/bg.jpg

![image-20220827192454353](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031627939.png)

### 2.4 返回出错图片

修改网关服务器102

![image-20220827192541169](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031627395.png)

![image-20220827192619218](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031627204.png)

访问192.168.8.103:

![image-20220827192629131](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031627307.png)', 'https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg@master/blog/coverImage/6286c4b2-5826-4981-bed8-186d7dec7d2f.png', 1, 0, 0, '2026-03-03 16:33:34', '2026-03-03 16:55:11')
ON CONFLICT DO NOTHING;

INSERT INTO "articles" ("id", "user_id", "category_id", "title", "summary", "content", "cover_image", "view_count", "favorite_count", "comment_count", "created_at", "updated_at") VALUES
  (12, 1, 1, 'Canvas基本介绍和使用', '本文详细介绍 Canvas 的基础概念、环境搭建与常用绘图 API，结合路径、样式、文本、图片等实战用法，帮助前端开发者快速掌握 Canvas 绘图与动态可视化开发。', '## 01 【认识canvas】

### 1.概述

`<canvas>`元素用于生成图像。它本身就像一个画布，JavaScript 通过操作它的 API，在上面生成图像。它的底层是一个个像素，基本上`<canvas>`是一个可以用 JavaScript 操作的位图（bitmap）。

它与 SVG 图像的区别在于，`<canvas>`是脚本调用各种方法生成图像，SVG 则是一个 XML 文件，通过各种子元素生成图像。

使用 Canvas API 之前，需要在网页里面新建一个`<canvas>`元素。

```html
<canvas id="myCanvas" width="400" height="250">
  您的浏览器不支持 Canvas
</canvas>
```

如果浏览器不支持这个 API，就会显示`<canvas>`标签中间的文字：“您的浏览器不支持 Canvas”。

每个`<canvas>`元素都有一个对应的`CanvasRenderingContext2D`对象（上下文对象）。Canvas API 就定义在这个对象上面。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');
```

上面代码中，`<canvas>`元素节点对象的`getContext()`方法，返回的就是`CanvasRenderingContext2D`对象。

注意，Canvas API 需要`getContext`方法指定参数`2d`，表示该`<canvas>`节点生成 2D 的平面图像。如果参数是`webgl`，就表示用于生成 3D 的立体图案，这部分属于 WebGL API。

按照用途，Canvas API 分成两大部分：绘制图形和图像处理。

## 02 【canvas绘制基本图形】

Canvas 画布提供了一个作图的平面空间，该空间的每个点都有自己的坐标。原点`(0, 0)`位于图像左上角，`x`轴的正向是原点向右，`y`轴的正向是原点向下。

### 1.绘制三角形

以下方法和属性用来绘制路径。

- `CanvasRenderingContext2D.beginPath()`：开始绘制路径。
- `CanvasRenderingContext2D.closePath()`：结束路径，返回到当前路径的起始点，会从当前点到起始点绘制一条直线。如果图形已经封闭，或者只有一个点，那么此方法不会产生任何效果。
- `CanvasRenderingContext2D.moveTo()`：设置路径的起点，即将一个新路径的起始点移动到`(x，y)`坐标。
- `CanvasRenderingContext2D.lineTo()`：使用直线从当前点连接到`(x, y)`坐标。
- `CanvasRenderingContext2D.fill()`：在路径内部填充颜色（默认为黑色）。
- `CanvasRenderingContext2D.stroke()`：路径线条着色（默认为黑色）。
- `CanvasRenderingContext2D.fillStyle`：指定路径填充的颜色和样式（默认为黑色）。
- `CanvasRenderingContext2D.strokeStyle`：指定路径线条的颜色和样式（默认为黑色）。

```js
/** @type {HTMLCanvasElement} */
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.beginPath();
ctx.moveTo(100, 100);
ctx.lineTo(200, 200);
ctx.lineTo(100, 200);
```

上面代码只是确定了路径的形状，画布上还看不出来，因为没有颜色。所以还需要着色。

```js
ctx.fill()
// 或者
ctx.stroke()
```

上面代码中，这两个方法都可以使得路径可见。

`fill()`在路径内部填充颜色，使之变成一个实心的图形；

<img src="https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031635502.png" alt="image-20221227185426891"  />

`stroke()`只对路径线条着色。

![image-20221227190156581](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031635873.png)

这两个方法默认都是使用黑色，可以使用`fillStyle`和`strokeStyle`属性指定其他颜色。

```js
ctx.fillStyle = ''red'';
ctx.fill();
// 或者
ctx.strokeStyle = ''red'';
ctx.stroke();
```

上面代码将填充和线条的颜色指定为红色。

![image-20221227190233092](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031636288.png)

### 2.绘制弧线

以下方法用于绘制弧形。

- `CanvasRenderingContext2D.arc()`：通过指定圆心和半径绘制弧形。
- `CanvasRenderingContext2D.arcTo()`：通过指定两根切线和半径绘制弧形。

`CanvasRenderingContext2D.arc()`主要用来绘制圆形或扇形。

```js
// 格式
ctx.arc(x, y, radius, startAngle, endAngle, anticlockwise)

// 实例
ctx.arc(50, 50, 30, 0, 2 * Math.PI, true)
```

`arc()`方法的`x`和`y`参数是圆心坐标，`radius`是半径，`startAngle`和`endAngle`则是扇形的起始角度和终止角度（以弧度表示），`anticlockwise`表示做图时应该逆时针画（`true`）还是顺时针画（`false`），这个参数用来控制扇形的方向（比如上半圆还是下半圆）。

![image-20221227193323852](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031636646.png)

上面代码绘制了一个半径30，起始角度为0，终止角度为 2 \* PI 的完整的圆。

绘制空心半圆的例子。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.moveTo(50, 100)
ctx.arc(100, 100, 50, 0, Math.PI, false)
ctx.stroke()
```

![image-20221227194258658](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031636217.png)

`CanvasRenderingContext2D.arcTo()`方法主要用来绘制圆弧，需要给出两个点的坐标，当前点与第一个点形成一条直线，第一个点与第二个点形成另一条直线，然后画出与这两根直线相切的弧线。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.beginPath();
ctx.moveTo(0, 0);
ctx.arcTo(50, 50, 100, 0, 25);
ctx.lineTo(100, 0);
ctx.stroke();
```

上面代码中，`arcTo()`有5个参数，前两个参数是第一个点的坐标，第三个参数和第四个参数是第二个点的坐标，第五个参数是半径。然后，`(0, 0)`与`(50, 50)`形成一条直线，然后`(50, 50)`与`(100, 0)`形成第二条直线。弧线就是与这两根直线相切的部分。

绘制一个笑脸

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.beginPath()
ctx.arc(150, 140, 100, 0, 2 * Math.PI, false)
ctx.stroke()
ctx.closePath()

ctx.beginPath()
ctx.arc(100, 100, 10, 0, 2 * Math.PI, false)
ctx.stroke()
ctx.closePath()

ctx.beginPath()
ctx.arc(200, 100, 10, 0, 2 * Math.PI, false)
ctx.stroke()
ctx.closePath()

ctx.beginPath()
ctx.arc(150, 140, 70, 0, Math.PI, false)
ctx.stroke()
ctx.closePath()
```

![image-20221227202144199](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031636195.png)

### 3.绘制矩形

以下方法用来绘制矩形。

- `CanvasRenderingContext2D.rect()`：绘制矩形路径。
- `CanvasRenderingContext2D.fillRect()`：填充一个矩形。
- `CanvasRenderingContext2D.strokeRect()`：绘制矩形边框。
- `CanvasRenderingContext2D.clearRect()`：指定矩形区域的像素都变成透明。

上面四个方法的格式都一样，都接受四个参数，分别是矩形左上角的横坐标和纵坐标、矩形的宽和高。

`CanvasRenderingContext2D.rect()`方法用于绘制矩形路径。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.rect(10, 10, 100, 100);
ctx.fill();
```

![image-20221227202533630](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031636681.png)

上面代码绘制一个正方形，左上角坐标为`(10, 10)`，宽和高都为100。

`CanvasRenderingContext2D.fillRect()`用来向一个矩形区域填充颜色。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.fillStyle = ''#bfa'';
ctx.fillRect(10, 10, 100, 100);
```

![image-20221227202811172](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031636034.png)

上面代码绘制一个绿色的正方形，左上角坐标为`(10, 10)`，宽和高都为100。

`CanvasRenderingContext2D.strokeRect()`用来绘制一个矩形区域的边框。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.strokeStyle = ''green'';
ctx.strokeRect(10, 10, 100, 100);
```

上面代码绘制一个绿色的空心正方形，左上角坐标为`(10, 10)`，宽和高都为100。

![image-20221227202908811](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031636048.png)

`CanvasRenderingContext2D.clearRect()`用于擦除指定矩形区域的像素颜色，等同于把早先的绘制效果都去除。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.fillRect(10, 10, 100, 100);
ctx.clearRect(15, 15, 90, 90);
```

![image-20221227203628451](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031636678.png)

上面代码先绘制一个 100 x 100 的正方形，然后在它的内部擦除 90 x 90 的区域，等同于形成了一个5像素宽度的边框。

## 03 【canvas样式控制】

### 1.线性

以下的方法和属性控制线条的视觉特征。

- `CanvasRenderingContext2D.lineWidth`：指定线条的宽度，默认为1.0。
- `CanvasRenderingContext2D.lineCap`：指定线条末端的样式，有三个可能的值：`butt`（默认值，末端为矩形）、`round`（末端为圆形）、`square`（末端为突出的矩形，矩形宽度不变，高度为线条宽度的一半）。
- `CanvasRenderingContext2D.lineJoin`：指定线段交点的样式，有三个可能的值：`round`（交点为扇形）、`bevel`（交点为三角形底边）、`miter`（默认值，交点为菱形)。
- `CanvasRenderingContext2D.miterLimit`：指定交点菱形的长度，默认为10。该属性只在`lineJoin`属性的值等于`miter`时有效。
- `CanvasRenderingContext2D.getLineDash()`：返回一个数组，表示虚线里面线段和间距的长度。
- `CanvasRenderingContext2D.setLineDash()`：数组，用于指定虚线里面线段和间距的长度。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.beginPath();
ctx.moveTo(100, 100);
ctx.lineTo(200, 200);
ctx.lineTo(100, 200);

ctx.lineWidth = 3;
ctx.lineCap = ''round'';
ctx.lineJoin = ''round'';
ctx.setLineDash([15, 5]);
ctx.stroke();
```

![image-20221227210236975](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031637542.png)

上面代码中，线条的宽度为3，线条的末端和交点都改成圆角，并且设置为虚线。

### 2.渐变色

以下方法用于设置渐变效果和图像填充效果。

- `CanvasRenderingContext2D.createLinearGradient()`：定义线性渐变样式。
- `CanvasRenderingContext2D.createRadialGradient()`：定义辐射渐变样式。
- `CanvasRenderingContext2D.createPattern()`：定义图像填充样式。

`createLinearGradient()`方法按照给定直线，生成线性渐变的样式。

```js
ctx.createLinearGradient(x0, y0, x1, y1)
```

`ctx.createLinearGradient(x0, y0, x1, y1)`方法接受四个参数：`x0`和`y0`是起点的横坐标和纵坐标，`x1`和`y1`是终点的横坐标和纵坐标。通过不同的坐标值，可以生成从上至下、从左到右的渐变等等。

该方法的返回值是一个`CanvasGradient`对象，该对象只有一个`addColorStop()`方向，用来指定渐变点的颜色。`addColorStop()`方法接受两个参数，第一个参数是0到1之间的一个位置量，0表示起点，1表示终点，第二个参数是一个字符串，表示 `CSS `颜色。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

var gradient = ctx.createLinearGradient(0, 0, 200, 0)
gradient.addColorStop(0, ''pink'')
gradient.addColorStop(1, ''skyblue'')
ctx.fillStyle = gradient
ctx.fillRect(10, 10, 200, 100)
```

![image-20221227211353828](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031637400.png)

上面代码中，定义了渐变样式`gradient`以后，将这个样式指定给`fillStyle`属性，然后`fillRect()`就会生成以这个样式填充的矩形区域。

`createRadialGradient()`方法定义一个辐射渐变，需要指定两个圆。

```js
ctx.createRadialGradient(x0, y0, r0, x1, y1, r1)
```

`createRadialGradient()`方法接受六个参数，`x0`和`y0`是辐射起始的圆的圆心坐标，`r0`是起始圆的半径，`x1`和`y1`是辐射终止的圆的圆心坐标，`r1`是终止圆的半径。

该方法的返回值也是一个`CanvasGradient`对象。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

var gradient = ctx.createRadialGradient(100, 100, 50, 100, 100, 100);
gradient.addColorStop(0, ''white'');
gradient.addColorStop(1, ''green'');
ctx.fillStyle = gradient;
ctx.fillRect(0, 0, 200, 200);
```

上面代码中，生成辐射样式以后，用这个样式填充一个矩形。

### 3.图像填充

`createPattern()`方法定义一个图像填充样式，在指定方向上不断重复该图像，填充指定的区域。

```js
ctx.createPattern(image, repetition)
```

该方法接受两个参数，第一个参数是图像数据，它可以是`<img>`元素，也可以是另一个`<canvas>`元素，或者一个表示图像的 Blob 对象。第二个参数是一个字符串，有四个可能的值，分别是`repeat`（双向重复）、`repeat-x`(水平重复)、`repeat-y`(垂直重复)、`no-repeat`(不重复)。如果第二个参数是空字符串或`null`，则等同于`null`。

该方法的返回值是一个`CanvasPattern`对象。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

var img = new Image();
img.src = ''https://example.com/pattern.png'';
img.onload = function( ) {
  var pattern = ctx.createPattern(img, ''repeat'');
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, 400, 400);
};
```

上面代码中，图像加载成功以后，使用`createPattern()`生成图像样式，然后使用这个样式填充指定区域。

### 4.阴影

以下属性用于设置阴影。

- `CanvasRenderingContext2D.shadowBlur`：阴影的模糊程度，默认为`0`。
- `CanvasRenderingContext2D.shadowColor`：阴影的颜色，默认为`black`。
- `CanvasRenderingContext2D.shadowOffsetX`：阴影的水平位移，默认为`0`。
- `CanvasRenderingContext2D.shadowOffsetY`：阴影的垂直位移，默认为`0`。

下面是一个例子。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.shadowOffsetX = 10;
ctx.shadowOffsetY = 10;
ctx.shadowBlur = 5;
ctx.shadowColor = ''rgba(0,0,0,0.5)'';

ctx.fillStyle = ''green'';
ctx.fillRect(10, 10, 100, 100);
```

![image-20221227212053929](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031638311.png)

## 04 【canvas绘制文字】

以下方法和属性用于绘制文本。

- `CanvasRenderingContext2D.fillText()`：在指定位置绘制实心字符。
- `CanvasRenderingContext2D.strokeText()`：在指定位置绘制空心字符。
- `CanvasRenderingContext2D.measureText()`：返回一个 TextMetrics 对象。
- `CanvasRenderingContext2D.font`：指定字型大小和字体，默认值为`10px sans-serif`。
- `CanvasRenderingContext2D.textAlign`：文本的对齐方式，默认值为`start`。
- `CanvasRenderingContext2D.direction`：文本的方向，默认值为`inherit`。
- `CanvasRenderingContext2D.textBaseline`：文本的垂直位置，默认值为`alphabetic`。

`fillText()`方法用来在指定位置绘制实心字符。

```
CanvasRenderingContext2D.fillText(text, x, y [, maxWidth])
```

该方法接受四个参数。

- `text`：所要填充的字符串。
- `x`：文字起点的横坐标，单位像素。
- `y`：文字起点的纵坐标，单位像素。
- `maxWidth`：文本的最大像素宽度。该参数可选，如果省略，则表示宽度没有限制。如果文本实际长度超过这个参数指定的值，那么浏览器将尝试用较小的字体填充。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.fillText(''Hello world'', 50, 50);
```

![image-20221228155435605](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031638394.png)

上面代码在`(50, 50)`位置写入字符串`Hello world`。

注意，`fillText()`方法不支持文本断行，所有文本一定出现在一行内。如果要生成多行文本，只有调用多次`fillText()`方法。

`strokeText()`方法用来添加空心字符，它的参数与`fillText()`一致。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.font = ''Bold Arial''
ctx.strokeText(''Hello world'', 50, 50);
```

上面这两种方法绘制的文本，默认都是`10px`大小、`sans-serif`字体，`font`属性可以改变字体设置。该属性的值是一个字符串，使用 CSS 的`font`属性即可。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.font = ''Bold 20px Arial'';
ctx.fillText(''Hello world'', 50, 50);
```

![image-20221228155524549](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031639958.png)

`textAlign`属性用来指定文本的对齐方式。它可以取以下几个值。

- `left`：左对齐
- `right`：右对齐
- `center`：居中
- `start`：默认值，起点对齐（从左到右的文本为左对齐，从右到左的文本为右对齐）。
- `end`：结尾对齐（从左到右的文本为右对齐，从右到左的文本为左对齐）。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.font = ''Bold 20px Arial'';
ctx.textAlign = ''center'';
ctx.fillText(''Hello world'', 50, 50);
```

![image-20221228155708069](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031639585.png)

`direction`属性指定文本的方向，默认值为`inherit`，表示继承`<canvas>`或`document`的设置。其他值包括`ltr`（从左到右）和`rtl`（从右到左）。

`textBaseline`属性指定文本的垂直位置，可以取以下值。

- `top`：上部对齐（字母的基线是整体上移）。
- `hanging`：悬挂对齐（字母的上沿在一根直线上），适用于印度文和藏文。
- `middle`：中部对齐（字母的中线在一根直线上）。
- `alphabetic`：默认值，表示字母位于字母表的正常位置（四线格的第三根线）。
- `ideographic`：下沿对齐（字母的下沿在一根直线上），使用于东亚文字。
- `bottom`：底部对齐（字母的基线下移）。对于英文字母，这个设置与`ideographic`没有差异。

`measureText()`方法接受一个字符串作为参数，返回一个 TextMetrics 对象，可以从这个对象上面获取参数字符串的信息，目前主要是文本渲染后的宽度（`width`）。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

var text1 = ctx.measureText(''Hello world'');
text1.width // 55.14

ctx.font = ''Bold 20px Arial'';
var text2 = ctx.measureText(''Hello world'');
text2.width // 107.78
```

上面代码中，`10px`大小的字符串`Hello world`，渲染后宽度为`49.46`。放大到`20px`以后，宽度为`107.78`。

## 05 【canvas图像变换】

以下方法用于图像变换。

- `CanvasRenderingContext2D.rotate()`：图像旋转
- `CanvasRenderingContext2D.scale()`：图像缩放
- `CanvasRenderingContext2D.translate()`：图像平移
- `CanvasRenderingContext2D.transform()`：通过一个变换矩阵完成图像变换
- `CanvasRenderingContext2D.setTransform()`：取消前面的图像变换

### 1.rotate()

`CanvasRenderingContext2D.rotate()`方法用于图像旋转。它接受一个弧度值作为参数，表示顺时针旋转的度数。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.rotate(45 * Math.PI / 180);
ctx.fillRect(70, 0, 100, 30);
```

![image-20221228162422216](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031639617.png)

上面代码会显示一个顺时针倾斜45度的矩形。注意，`rotate()`方法必须在`fillRect()`方法之前调用，否则是不起作用的。

旋转中心点始终是画布左上角的原点。如果要更改中心点，需要使用`translate()`方法移动画布。

### 2.scale()

`CanvasRenderingContext2D.scale()`方法用于缩放图像。它接受两个参数，分别是`x`轴方向的缩放因子和`y`轴方向的缩放因子。默认情况下，一个单位就是一个像素，缩放因子可以缩放单位，比如缩放因子`0.5`表示将大小缩小为原来的50%，缩放因子`10`表示放大十倍。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.scale(10, 3);
ctx.fillRect(10, 10, 10, 10);
```

![image-20221228162708177](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031639032.png)

上面代码中，原来的矩形是 10 x 10，缩放后展示出来是 100 x 30。

如果缩放因子为1，就表示图像没有任何缩放。如果为-1，则表示方向翻转。`ctx.scale(-1, 1)`为水平翻转，`ctx.scale(1, -1)`表示垂直翻转。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.scale(1, -2);
ctx.font = "16px serif";
ctx.fillText(''Hello world!'', 20, -20);
```

![image-20221228163052256](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031639969.png)

上面代码会显示一个水平倒转的、高度放大2倍的`Hello World!`。

注意，负向缩放本质是坐标翻转，所针对的坐标轴就是画布左上角原点的坐标轴。

### 3.translate()

`CanvasRenderingContext2D.translate()`方法用于平移图像。它接受两个参数，分别是 x 轴和 y 轴移动的距离（单位像素）。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.fillRect(0, 0, 100, 100)

ctx.translate(50, 50)
ctx.fillStyle = ''red''
ctx.fillRect(0, 0, 100, 100)
```

![image-20221228163516530](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031639549.png)

### 4.transform()

`CanvasRenderingContext2D.transform()`方法接受一个变换矩阵的六个元素作为参数，完成缩放、旋转、移动和倾斜等变形。

它的使用格式如下。

```js
ctx.transform(a, b, c, d, e, f);
/*
a:水平缩放(默认值1，单位倍数)
b:水平倾斜(默认值0，单位弧度)
c:垂直倾斜(默认值0，单位弧度)
d:垂直缩放(默认值1，单位倍数)
e:水平位移(默认值0，单位像素)
f:垂直位移(默认值0，单位像素)
*/
```

下面是一个例子。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.transform(2, 0, 0, 1, 50, 50);
ctx.fillRect(0, 0, 100, 100);
```

上面代码中，原始图形是 100 x 100 的矩形，结果缩放成 200 x 100 的矩形，并且左上角从`(0, 0)`移动到`(50, 50)`。

注意，多个`transform()`方法具有叠加效果。

### 5.setTransform()

`CanvasRenderingContext2D.setTransform()`方法取消前面的图形变换，将画布恢复到该方法指定的状态。该方法的参数与`transform()`方法完全一致。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

ctx.translate(50, 50);
ctx.fillRect(0, 0, 100, 100);

ctx.setTransform(1, 0, 0, 1, 0, 0);
ctx.fillRect(0, 0, 100, 100);
```

上面代码中，第一个`fillRect()`方法绘制的矩形，左上角从`(0, 0)`平移到`(50, 50)`。`setTransform()`方法取消了这个变换（已绘制的图形不受影响），将画布恢复到默认状态（变换矩形`1, 0, 0, 1, 0, 0`），所以第二个矩形的左上角回到`(0, 0)`。

## 06 【canvas图像合成】

在默认情况之下，如果在Canvas之中将某个物体（源）绘制在另一个物体（目标）之上，那么浏览器就会简单地把源特体的图像叠放在目标物体图像上面。

简单点讲，在Canvas中，把图像源和目标图像，通过Canvas中的`globalCompositeOperation`操作，可以得到不同的效果，比如下图：

![image-20221228191528802](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031641908.png)

正如上图，红苹果和黑色的圆，通过`globalCompositeOperation`的`destination-out`就变成了被咬了一口的红苹果。也就是说，在Canvas中通过图像的合成，我们可以实现一些与众不同的效果，比如我们要制作一个刮刮卡抽奖的效果。 今天我们就来了解Canvas中的图像合成怎么使用。

在Canvas中`globalCompositeOperation`属性的值总共有**26**种类型，每种类型都将前生不一样的效果，当然你可能看到效果都将不样，甚至有一些效果在浏览器中并不能正常的渲染。不过不要紧，我们简单的了解这26种类型其代表的含意以及产生的效果。

```js
ctx.beginPath()
ctx.fillStyle = ''red''
ctx.arc(40, 100, 80, 0, Math.PI * 2, true)
ctx.fill()
ctx.closePath()
```

上面的代码将在Canvas画布上绘制一个半径为`80px`的红色圆形，在这里把它称为图像源。

```js
ctx.beginPath()
ctx.fillStyle = ''orange''
ctx.arc(120, 100, 80, 0, Math.PI * 2, true)
ctx.fill()
ctx.closePath()
```

这段代码将在Canvas画布上绘制一个半径为`80px`的橙色圆形，在这里把它称为图像目标。在图像源和目标图像之间设置`globalCompositeOperation`的值，就可以完成图像的合成操作：

```js
ctx.beginPath()
ctx.fillStyle = ''red''
ctx.arc(40, 100, 80, 0, Math.PI * 2, true)
ctx.fill()
ctx.closePath()

ctx.globalCompositeOperation = ''source-in''

ctx.beginPath()
ctx.fillStyle = ''orange''
ctx.arc(120, 100, 80, 0, Math.PI * 2, true)
ctx.fill()
ctx.closePath()
```

此时得到的效果如下：

![image-20221228193200050](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031641296.png)

1. source-over

`source-over`是`globalCompositeOperation`属性的默认值。源图形覆盖目标图形，源图形不透明的地方显示源图形，其余显示目标图形

![image-20221228193248059](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031641175.png)

2. source-in

`source-in`：目标图形和源图形重叠且都不透明的部分才被绘制

![image-20221228193301630](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031642348.png)

3. source-out

`source-out`：目标图形和源图形不重叠的部分会被绘制

![image-20221228193324939](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031642967.png)

4. source-atop

`source-atop`：目标图形和源图形内容重叠的部分的目标图形会被绘制

![image-20221228193349396](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031642741.png)

5. destination-over

`destination-over`：目标图形和源图形内容后面的目标图形会被绘制

![image-20221228194821738](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031642236.png)

| source-over      | 默认。在目标图像上显示源图像。                                               |
| ---------------- | ---------------------------------------------------------------------------- |
| source-atop      | 在目标图像顶部显示源图像。源图像位于目标图像之外的部分是不可见的。           |
| source-in        | 在目标图像中显示源图像。只有目标图像内的源图像部分会显示，目标图像是透明的。 |
| source-out       | 在目标图像之外显示源图像。只会显示目标图像之外源图像部分，目标图像是透明的。 |
| destination-over | 在源图像上方显示目标图像。                                                   |
| destination-atop | 在源图像顶部显示目标图像。源图像之外的目标图像部分不会被显示。               |
| destination-in   | 在源图像中显示目标图像。只有源图像内的目标图像部分会被显示，源图像是透明的。 |
| destination-out  | 在源图像外显示目标图像。只有源图像外的目标图像部分会被显示，源图像是透明的。 |
| lighter          | 显示源图像 + 目标图像。                                                      |
| copy             | 显示源图像。忽略目标图像。                                                   |
| xor              | 使用异或操作对源图像与目标图像进行组合。                                     |

具体每个值对应的描述，可以[点击这里查阅](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/globalCompositeOperation)。

具体效果可以看下面的实现效果：

https://jsrun.net/tw3Kp/edit

刮刮卡练习:

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="X-UA-Compatible" content="IE=edge" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Document</title>
    <style>
      * {
        margin: 0;
        padding: 0;
      }

      #card {
        position: absolute;
        width: 400px;
        height: 250px;
        text-align: center;
        line-height: 250px;
      }

      #myCanvas {
        position: relative;
      }
    </style>
  </head>
  <body>
    <div id="card">谢谢惠顾</div>
    <canvas id="myCanvas" width="400" height="250"> 您的浏览器不支持 Canvas</canvas>

    <script>
      /** @type {HTMLCanvasElement} */
      var canvas = document.getElementById(''myCanvas'')
      var card = document.getElementById(''card'')
      var isDraw = false
      var ctx = canvas.getContext(''2d'')

      ctx.beginPath()
      ctx.fillStyle = ''#ccc''
      ctx.fillRect(0, 0, 400, 250)
      ctx.closePath()

      ctx.globalCompositeOperation = ''destination-out''

      canvas.addEventListener(''mousedown'', () => (isDraw = true))
      canvas.addEventListener(''mouseup'', () => (isDraw = false))
      canvas.addEventListener(''mousemove'', e => {
        if (!isDraw) return
        ctx.beginPath()
        ctx.arc(e.pageX, e.pageY, 20, 0, 2 * Math.PI, true)
        ctx.fill()
        ctx.closePath()
      })

      if (Math.random() < 0.1) card.textContent = ''一等奖''
    </script>
  </body>
</html>
```

## 07 【canvas图像处理】

### 1.绘制图片

Canvas API 允许将图像文件写入画布，做法是读取图片后，使用`drawImage()`方法将这张图片放上画布。

`CanvasRenderingContext2D.drawImage()`有三种使用格式。

```js
ctx.drawImage(image, dx, dy);
ctx.drawImage(image, dx, dy, dWidth, dHeight);
ctx.drawImage(image, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight);
```

各个参数的含义如下。

- image：图像元素
- sx：图像内部的横坐标，用于映射到画布的放置点上。
- sy：图像内部的纵坐标，用于映射到画布的放置点上。
- sWidth：图像在画布上的宽度，会产生缩放效果。如果未指定，则图像不会缩放，按照实际大小占据画布的宽度。
- sHeight：图像在画布上的高度，会产生缩放效果。如果未指定，则图像不会缩放，按照实际大小占据画布的高度。
- dx：画布内部的横坐标，用于放置图像的左上角
- dy：画布内部的纵坐标，用于放置图像的右上角
- dWidth：图像在画布内部的宽度，会产生缩放效果。
- dHeight：图像在画布内部的高度，会产生缩放效果。

下面是最简单的使用场景，将图像放在画布上，两者左上角对齐。

```js
var canvas = document.getElementById(''myCanvas'');
var ctx = canvas.getContext(''2d'');

var img = new Image();
img.src = ''image.png'';
img.onload = function () {
  ctx.drawImage(img, 0, 0);
};
```

上面代码将一个 PNG 图像放入画布。这时，图像将是原始大小，如果画布小于图像，就会只显示出图像左上角，正好等于画布大小的那一块。

![image-20221228202847847](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031643724.png)

如果要显示完整的图片，可以用图像的宽和高，设置成画布的宽和高。

```js
var canvas = document.getElementById(''myCanvas'')
var ctx = canvas.getContext(''2d'')
var img = new Image()
img.src = ''./images/girl.webp''

img.onload = function () {
  ctx.drawImage(this, 0, 0, 400, 250)
}
```

![image-20221228203055093](https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg/blog/mdImage/202603031643268.png)

### 2.图片裁剪

```js
ctx.drawImage(this, 640, 0, 1280, 720, 0, 0, 400, 250)
```', 'https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg@master/blog/coverImage/487e6c53-c139-4423-bbee-bfe38e05b2aa.png', 6, 0, 0, '2026-03-03 16:50:19', '2026-03-04 03:08:28')
ON CONFLICT DO NOTHING;
