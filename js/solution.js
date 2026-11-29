function share_gift_kakao(cp_id){
	$.ajax({
		type: "post",
		dataType: "json",
		url: g5_shop_url+"/ajax.gift_coupon_info.php",
		async: false,
		data: {"cp_id":cp_id},
		success: function (data) {
			if(data['error']){
				alert(data['error']);
				return false;
			} else {
				if (g5_kakao_js_key) {
					Kakao.Link.sendDefault({
						objectType: 'feed',
						content: {
							title: data['subject'].replace(/\\n/g, "\n"),
							description: data['content'].replace(/\\n/g, "\n"),
							imageUrl: data['image'],
							link: {
								mobileWebUrl: data['url'],
								webUrl: data['url']
							}
						}
					});					
				} else {
					alert("Coming soon :)");
					return false;
				}
			}
		}
	});
}// end function 

/*
//메인에서 all_menu_btn 호버시
$(".at-menu .menu-ul > li").on("click",function(){
	var menu_index = $(this).index();
	if(menu_index == 0){
		if($(this).hasClass("active")){
			$(".all_menu").slideUp(200);
			$(this).removeClass("active");
		}else{
			$(".all_menu").stop().slideDown(300);
			$(this).addClass("active");
		}			
	}
});
*/