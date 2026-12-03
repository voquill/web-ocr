// Rewrites opencv.js so that it never builds a function from a string.
//
// opencv.js is compiled with an Emscripten whose embind glue calls `new Function(...)` in four
// places, the first of them while the module loads. A page served with a Content-Security-Policy
// that has no 'unsafe-eval' refuses that, so the library never starts. Each rewrite replaces one
// of those places with a closure that does the same work, the way Emscripten's own
// DYNAMIC_EXECUTION=0 glue does.
//
// `from` is the exact text in @techstark/opencv-js 4.9.0-release.3. When a version bump changes
// any of it, the build fails here instead of shipping a file that still needs 'unsafe-eval'.

const REWRITES = [
  {
    name: 'createNamedFunction',
    from: String.raw`function createNamedFunction(name,body){name=makeLegalFunctionName(name);return new Function("body","return function "+name+"() {\n"+'    "use strict";'+"    return body.apply(this, arguments);\n"+"};\n")(body)}`,
    to: String.raw`function createNamedFunction(name,body){name=makeLegalFunctionName(name);return{[name]:function(){"use strict";return body.apply(this,arguments)}}[name]}`,
  },
  {
    name: 'makeDynCaller',
    from: String.raw`function makeDynCaller(dynCall){var args=[];for(var i=1;i<signature.length;++i){args.push("a"+i)}var name="dynCall_"+signature+"_"+rawFunction;var body="return function "+name+"("+args.join(", ")+") {\n";body+="    return dynCall(rawFunction"+(args.length?", ":"")+args.join(", ")+");\n";body+="};\n";return new Function("dynCall","rawFunction",body)(dynCall,rawFunction)}`,
    to: String.raw`function makeDynCaller(dynCall){var argCount=signature.length-1;return function(){var args=new Array(argCount+1);args[0]=rawFunction;for(var i=0;i<argCount;++i){args[i+1]=arguments[i]}return dynCall.apply(null,args)}}`,
  },
  {
    name: 'craftInvokerFunction',
    from: String.raw`var returns=argTypes[0].name!=="void";var argsList="";var argsListWired="";for(var i=0;i<argCount-2;++i){argsList+=(i!==0?", ":"")+"arg"+i;argsListWired+=(i!==0?", ":"")+"arg"+i+"Wired"}var invokerFnBody="return function "+makeLegalFunctionName(humanName)+"("+argsList+") {\n"+"if (arguments.length !== "+(argCount-2)+") {\n"+"throwBindingError('function "+humanName+" called with ' + arguments.length + ' arguments, expected "+(argCount-2)+" args!');\n"+"}\n";if(needsDestructorStack){invokerFnBody+="var destructors = [];\n"}var dtorStack=needsDestructorStack?"destructors":"null";var args1=["throwBindingError","invoker","fn","runDestructors","retType","classParam"];var args2=[throwBindingError,cppInvokerFunc,cppTargetFunc,runDestructors,argTypes[0],argTypes[1]];if(isClassMethodFunc){invokerFnBody+="var thisWired = classParam.toWireType("+dtorStack+", this);\n"}for(var i=0;i<argCount-2;++i){invokerFnBody+="var arg"+i+"Wired = argType"+i+".toWireType("+dtorStack+", arg"+i+"); // "+argTypes[i+2].name+"\n";args1.push("argType"+i);args2.push(argTypes[i+2])}if(isClassMethodFunc){argsListWired="thisWired"+(argsListWired.length>0?", ":"")+argsListWired}invokerFnBody+=(returns?"var rv = ":"")+"invoker(fn"+(argsListWired.length>0?", ":"")+argsListWired+");\n";if(needsDestructorStack){invokerFnBody+="runDestructors(destructors);\n"}else{for(var i=isClassMethodFunc?1:2;i<argTypes.length;++i){var paramName=i===1?"thisWired":"arg"+(i-2)+"Wired";if(argTypes[i].destructorFunction!==null){invokerFnBody+=paramName+"_dtor("+paramName+"); // "+argTypes[i].name+"\n";args1.push(paramName+"_dtor");args2.push(argTypes[i].destructorFunction)}}}if(returns){invokerFnBody+="var ret = retType.fromWireType(rv);\n"+"return ret;\n"}else{}invokerFnBody+="}\n";args1.push(invokerFnBody);var invokerFunction=new_(Function,args1).apply(null,args2);return invokerFunction}`,
    // `wired` is what the C++ invoker is called with: the target function, then `this` for a
    // class method, then the arguments. So argTypes[i] is at wired[i] for a class method and at
    // wired[i-1] otherwise.
    to: String.raw`var returns=argTypes[0].name!=="void";var expectedArgCount=argCount-2;var wiredOffset=isClassMethodFunc?0:1;var invokerName=makeLegalFunctionName(humanName);var invokerFunction={[invokerName]:function(){if(arguments.length!==expectedArgCount){throwBindingError("function "+humanName+" called with "+arguments.length+" arguments, expected "+expectedArgCount+" args!")}var destructors=needsDestructorStack?[]:null;var wired=[cppTargetFunc];if(isClassMethodFunc){wired.push(argTypes[1].toWireType(destructors,this))}for(var i=0;i<expectedArgCount;++i){wired.push(argTypes[i+2].toWireType(destructors,arguments[i]))}var rv=cppInvokerFunc.apply(null,wired);if(needsDestructorStack){runDestructors(destructors)}else{for(var i=isClassMethodFunc?1:2;i<argTypes.length;++i){var dtor=argTypes[i].destructorFunction;if(dtor!==null){dtor(wired[i-wiredOffset])}}}if(returns){return argTypes[0].fromWireType(rv)}}}[invokerName];return invokerFunction}`,
  },
  {
    name: '__emval_get_method_caller',
    from: String.raw`var signatureName=retType.name+"_$"+types.slice(1).map(function(t){return t.name}).join("_")+"$";var params=["retType"];var args=[retType];var argsList="";for(var i=0;i<argCount-1;++i){argsList+=(i!==0?", ":"")+"arg"+i;params.push("argType"+i);args.push(types[1+i])}var functionName=makeLegalFunctionName("methodCaller_"+signatureName);var functionBody="return function "+functionName+"(handle, name, destructors, args) {\n";var offset=0;for(var i=0;i<argCount-1;++i){functionBody+="    var arg"+i+" = argType"+i+".readValueFromPointer(args"+(offset?"+"+offset:"")+");\n";offset+=types[i+1]["argPackAdvance"]}functionBody+="    var rv = handle[name]("+argsList+");\n";for(var i=0;i<argCount-1;++i){if(types[i+1]["deleteObject"]){functionBody+="    argType"+i+".deleteObject(arg"+i+");\n"}}if(!retType.isVoid){functionBody+="    return retType.toWireType(destructors, rv);\n"}functionBody+="};\n";params.push(functionBody);var invokerFunction=new_(Function,params).apply(null,args);return __emval_addMethodCaller(invokerFunction)}`,
    to: String.raw`var invokerFunction=function(handle,name,destructors,args){var argv=new Array(argCount-1);var offset=0;for(var i=0;i<argCount-1;++i){argv[i]=types[i+1].readValueFromPointer(args+offset);offset+=types[i+1]["argPackAdvance"]}var rv=handle[name].apply(handle,argv);for(var i=0;i<argCount-1;++i){if(types[i+1]["deleteObject"]){types[i+1].deleteObject(argv[i])}}if(!retType.isVoid){return retType.toWireType(destructors,rv)}};return __emval_addMethodCaller(invokerFunction)}`,
  },
]

// Anything that turns a string into code
const CODE_GENERATION = [/\bnew\s+Function\b/, /\bnew_\(\s*Function\b/, /(?<![\w$.])Function\(/, /(?<![\w$.])eval\(/]

export function withoutCodeGeneration(source) {
  let output = source
  for (const { name, from, to } of REWRITES) {
    const found = output.split(from).length - 1
    if (found !== 1) {
      throw new Error(`opencv.js: expected ${name} once in the form this build rewrites, found it ${found} times`)
    }
    output = output.replace(from, () => to)
  }
  const left = CODE_GENERATION.find((pattern) => pattern.test(output))
  if (left) {
    throw new Error(`opencv.js still builds code from a string after the rewrites (${left})`)
  }
  return output
}
